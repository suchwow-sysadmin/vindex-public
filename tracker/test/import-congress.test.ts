import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parse } from "yaml";
import { assignIds, parseHouse, parseSenate, runImport, slug } from "../src/import-congress";
import { validateDir } from "../src/validate";

const FIX = join(import.meta.dir, "fixtures", "congress");
const houseXml = readFileSync(join(FIX, "house-sample.xml"));
const senateXml = readFileSync(join(FIX, "senate-sample.xml"));
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "vindex-congress-"));
  mkdirSync(join(dir, "actors"), { recursive: true });
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const actor = (id: string) => parse(readFileSync(join(dir, "actors", `${id}.yaml`), "utf8"));
const run = () => runImport({ houseXml, senateXml, recordsDir: dir, retrievedOn: "2026-11-19", all: true });
const runLinked = () => runImport({ houseXml, senateXml, recordsDir: dir, retrievedOn: "2026-11-19" });
const onlyOrphans = (errors: { code: string }[]) => errors.filter((e) => e.code !== "ORPHAN_ACTOR");

describe("parsing", () => {
  test("house: members, vacancy, titles, start dates", () => {
    const p = parseHouse(houseXml.toString());
    expect(p.members.length).toBe(7);
    expect(p.vacancies).toEqual([{ chamber: "House", seat: "FL20", state: "FL", district: "20th" }]);
    expect(p.congress).toBe("119");
    expect(p.publishedOn).toBe("2026-11-03");
    const by = Object.fromEntries(p.members.map((m) => [m.bioguide, m]));
    expect(by.R000001.name).toBe("Alex J. Rivers III");
    expect(by.R000001.start).toBe("2025-01-03");
    expect(by.E000001.title).toBe("Delegate");
    expect(by.P000001.title).toBe("Resident Commissioner");
    expect(by.H000002.title).toBe("Representative");
  });
  test("senate: names joined, no start date", () => {
    const p = parseSenate(senateXml.toString());
    expect(p.members.map((m) => m.name)).toEqual(["Casey D. Morrow", "Sam Avery"]);
    expect(p.members.every((m) => m.start === undefined && m.title === "Senator")).toBe(true);
    expect(p.publishedOn).toBe("2026-11-18");
  });
  test("slug folds accents and drops apostrophes", () => {
    expect(slug("Rosa Luz Ibáñez")).toBe("rosa-luz-ibanez");
    expect(slug("María José Peña")).toBe("maria-jose-pena");
    expect(slug("Beth O’Rourke")).toBe("beth-orourke");
  });
});

describe("import", () => {
  test("writes one valid draft Actor per seated member, none for the vacancy", async () => {
    const r = run();
    expect(r.written).toBe(9);
    expect(r.house).toEqual({ listed: 8, seated: 7 });
    expect(r.vacancies.map((v) => v.seat)).toEqual(["FL20"]);
    expect(readdirSync(join(dir, "actors")).length).toBe(9);
    const { errors } = await validateDir(dir);
    expect(onlyOrphans(errors)).toEqual([]);
  });

  test("by default writes only members another record refers to", () => {
    mkdirSync(join(dir, "violations"), { recursive: true });
    writeFileSync(join(dir, "violations", "VIO-x.yaml"), "actors:\n  - { actor: ACT-alex-rivers, role: primary }\n");
    const r = runLinked();
    expect(r.written).toBe(1);
    expect(r.skipped).toBe(8);
    expect(readdirSync(join(dir, "actors"))).toEqual(["ACT-alex-rivers.yaml"]);
  });

  test("record shape", () => {
    run();
    const a = actor("ACT-alex-rivers");
    expect(a).toMatchObject({
      kind: "Actor",
      name: "Alex J. Rivers III",
      actor_type: "person",
      sources: ["SRC-house-clerk-member-data-2026-11-19"],
      verification: { status: "draft" },
    });
    expect(a.offices).toEqual([{ title: "Representative", body: "United States House of Representatives", branch: "legislative", start: "2025-01-03" }]);
    expect(a.notes).toContain("Party: R.");
    expect(a.notes).toContain("District: At Large.");
    expect(a.notes).toContain("Bioguide ID: R000001.");
    const s = actor("ACT-casey-d-morrow");
    expect(s.offices).toEqual([{ title: "Senator", body: "United States Senate", branch: "legislative" }]);
    expect(s.sources).toEqual(["SRC-senate-senators-xml-2026-11-19"]);
    expect(actor("ACT-morgan-ellis").offices[0].title).toBe("Delegate");
  });

  test("source records hash the exact bytes and carry the retrieval date", () => {
    run();
    const h = parse(readFileSync(join(dir, "sources", "SRC-house-clerk-member-data-2026-11-19.yaml"), "utf8"));
    const s = parse(readFileSync(join(dir, "sources", "SRC-senate-senators-xml-2026-11-19.yaml"), "utf8"));
    expect(h.content_sha256).toBe(sha(houseXml));
    expect(s.content_sha256).toBe(sha(senateXml));
    expect(h.retrieved_on).toBe("2026-11-19");
    expect(h.verification.status).toBe("cited");
  });

  test("same name in two states: both get the state, and it is reported", () => {
    const r = run();
    expect(actor("ACT-pat-lee-ca").name).toBe("Pat Lee");
    expect(actor("ACT-pat-lee-tx").name).toBe("Pat Lee");
    expect(r.collisions.map((c) => c.id)).toContain("ACT-pat-lee-ca");
    expect(r.collisions.map((c) => c.id)).toContain("ACT-pat-lee-tx");
  });

  test("an existing record this import did not write is left alone; the member gets the state", async () => {
    const existing = "kind: Actor\nid: ACT-jordan-hale\nname: Jordan Hale\nactor_type: person\nverification:\n  status: draft\n";
    writeFileSync(join(dir, "actors", "ACT-jordan-hale.yaml"), existing);
    const r = run();
    expect(readFileSync(join(dir, "actors", "ACT-jordan-hale.yaml"), "utf8")).toBe(existing);
    expect(actor("ACT-jordan-hale-ky").notes).toContain("Bioguide ID: H000002.");
    expect(r.collisions.find((c) => c.id === "ACT-jordan-hale-ky")?.with).toContain("existing record");
    expect(onlyOrphans((await validateDir(dir)).errors)).toEqual([]);
  });

  test("rerun is stable: output identical, records it wrote are not treated as collisions", () => {
    run();
    const before = Object.fromEntries(readdirSync(join(dir, "actors")).map((f) => [f, readFileSync(join(dir, "actors", f), "utf8")]));
    const r2 = run();
    const after = Object.fromEntries(readdirSync(join(dir, "actors")).map((f) => [f, readFileSync(join(dir, "actors", f), "utf8")]));
    expect(after).toEqual(before);
    expect(r2.collisions.map((c) => c.id).sort()).toEqual(["ACT-pat-lee-ca", "ACT-pat-lee-tx"]);
  });

  test("assignIds is independent of input order", () => {
    const p = parseHouse(houseXml.toString()).members;
    const a = assignIds(p, new Map()).ids;
    const b = assignIds([...p].reverse(), new Map()).ids;
    expect([...a].sort()).toEqual([...b].sort());
  });
});
