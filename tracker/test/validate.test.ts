// Rules under test come from the two PRDs and the approved plan, not from the validator's code:
//   - every Violation and Decision needs at least one Source
//   - verification is draft | cited | verified, and verified needs a named reviewer and date
//   - a cited Source needs a retrieval date and content hash; a verified one also needs an archive URL
//   - a cited Provision needs a primary source and an excerpt
//   - every reference resolves to a record of the right kind
//   - structured Bluebook parts must render to the stated citation
//   - ids are unique and match the filename
//   - a Violation states its legal_status (alleged, contested, or found by a court or official body),
//     and a finding must point to the decision or source that made it
//   - a Payment names payer, payee, basis and at least one source; an amount needs a currency,
//     and a payment with no amount must say the amount is undisclosed
import { afterAll, describe, expect, test } from "bun:test";
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parse, stringify } from "yaml";
import { loadSchemas, validateDir } from "../src/validate";

const VALID = join(import.meta.dir, "fixtures", "valid");
const CLI = join(import.meta.dir, "..", "src", "cli.ts");
const temps: string[] = [];

/** Copy the valid fixture set and apply one defect. */
function broken(mutate: (dir: string) => void): string {
  const dir = mkdtempSync(join(tmpdir(), "vindex-fixture-"));
  temps.push(dir);
  cpSync(VALID, dir, { recursive: true });
  mutate(dir);
  return dir;
}
function edit(dir: string, id: string, fn: (rec: any) => void) {
  const file = join(dir, `${id}.yaml`);
  const rec = parse(readFileSync(file, "utf8"));
  fn(rec);
  writeFileSync(file, stringify(rec));
}
afterAll(() => temps.forEach((d) => rmSync(d, { recursive: true, force: true })));

const KINDS = ["Category", "Source", "Provision", "Actor", "Loophole", "Remediation", "Violation", "Decision", "PrecedentViolation", "Payment"];

/** Each case: a name, the defect, the error code expected, and the record it must be reported against. */
const defects: [string, (dir: string) => void, string, string][] = [
  ["violation with no sources", (d) => edit(d, "VIO-test-event", (r) => (r.sources = [])), "SCHEMA", "VIO-test-event"],
  ["violation with sources key removed", (d) => edit(d, "VIO-test-event", (r) => delete r.sources), "SCHEMA", "VIO-test-event"],
  ["decision with no sources", (d) => edit(d, "DEC-test-order", (r) => (r.sources = [])), "SCHEMA", "DEC-test-order"],
  ["bad severity enum", (d) => edit(d, "VIO-test-event", (r) => (r.severity = "catastrophic")), "SCHEMA", "VIO-test-event"],
  ["bad branch enum", (d) => edit(d, "VIO-test-event", (r) => (r.branch = "media")), "SCHEMA", "VIO-test-event"],
  ["bad verification status", (d) => edit(d, "LOOP-test-gap", (r) => (r.verification.status = "confirmed")), "SCHEMA", "LOOP-test-gap"],
  ["missing verification block", (d) => edit(d, "LOOP-test-gap", (r) => delete r.verification), "SCHEMA", "LOOP-test-gap"],
  ["verified without reviewer", (d) => edit(d, "LOOP-test-gap", (r) => (r.verification = { status: "verified" })), "SCHEMA", "LOOP-test-gap"],
  ["verified with reviewer but no date", (d) => edit(d, "LOOP-test-gap", (r) => (r.verification = { status: "verified", reviewer: "A. Reviewer" })), "SCHEMA", "LOOP-test-gap"],
  ["cited source without content hash", (d) => edit(d, "SRC-test-order", (r) => delete r.content_sha256), "SCHEMA", "SRC-test-order"],
  ["cited source without retrieval date", (d) => edit(d, "SRC-test-order", (r) => delete r.retrieved_on), "SCHEMA", "SRC-test-order"],
  ["verified source without archive url", (d) => edit(d, "SRC-test-order", (r) => (r.verification = { status: "verified", reviewer: "A. Reviewer", reviewed_on: "2026-02-01" })), "SCHEMA", "SRC-test-order"],
  ["cited provision without excerpt", (d) => edit(d, "PROV-test-clause", (r) => { r.verification.status = "cited"; r.primary_source = "SRC-test-law"; }), "SCHEMA", "PROV-test-clause"],
  ["unknown field", (d) => edit(d, "ACT-test-office", (r) => (r.party = "none")), "SCHEMA", "ACT-test-office"],
  ["malformed date", (d) => edit(d, "VIO-test-event", (r) => (r.date_occurred = "January 1")), "SCHEMA", "VIO-test-event"],
  ["malformed docket number", (d) => edit(d, "DEC-test-order", (r) => (r.docket_number = "docket twelve")), "SCHEMA", "DEC-test-order"],
  ["lower-court decision without court name", (d) => edit(d, "DEC-test-district-ruling", (r) => delete r.court_name), "SCHEMA", "DEC-test-district-ruling"],
  ["supreme court decision with district docket number", (d) => edit(d, "DEC-test-order", (r) => (r.docket_number = "1:25-cv-00001")), "SCHEMA", "DEC-test-order"],
  ["explicit supreme court decision with district docket number", (d) => edit(d, "DEC-test-order", (r) => { r.court = "supreme_court"; r.docket_number = "1:25-cv-00001"; }), "SCHEMA", "DEC-test-order"],
  ["bad court enum", (d) => edit(d, "DEC-test-district-ruling", (r) => (r.court = "traffic_court")), "SCHEMA", "DEC-test-district-ruling"],
  ["dangling judge reference", (d) => edit(d, "DEC-test-district-ruling", (r) => (r.judges = ["ACT-nobody"])), "DANGLING_REF", "DEC-test-district-ruling"],
  ["unidentified actor without agency", (d) => edit(d, "ACT-test-ghost", (r) => delete r.agency), "SCHEMA", "ACT-test-ghost"],
  ["unidentified actor without incident date", (d) => edit(d, "ACT-test-ghost", (r) => delete r.incident_date), "SCHEMA", "ACT-test-ghost"],
  ["unidentified actor without sources", (d) => edit(d, "ACT-test-ghost", (r) => delete r.sources), "SCHEMA", "ACT-test-ghost"],
  ["identified ghost without the source that named them", (d) => edit(d, "ACT-test-ghost", (r) => (r.identified_as = "ACT-test-justice")), "SCHEMA", "ACT-test-ghost"],
  ["ghost identified as a missing record", (d) => edit(d, "ACT-test-ghost", (r) => { r.identified_as = "ACT-nobody"; r.identified_by = "SRC-test-order"; }), "DANGLING_REF", "ACT-test-ghost"],
  ["person record with ghost-only fields", (d) => edit(d, "ACT-test-justice", (r) => (r.identified_as = "ACT-test-office")), "SCHEMA", "ACT-test-justice"],
  ["actor that no other record points to", (d) => writeFileSync(join(d, "ACT-test-orphan.yaml"), "kind: Actor\nid: ACT-test-orphan\nname: Nobody Linked\nactor_type: person\nverification: { status: draft }\n"), "ORPHAN_ACTOR", "ACT-test-orphan"],
  ["actor whose only link is removed", (d) => edit(d, "VIO-test-event", (r) => (r.actors = r.actors.filter((a: any) => a.actor !== "ACT-test-ghost"))), "ORPHAN_ACTOR", "ACT-test-ghost"],
  ["violation actor with an unknown role", (d) => edit(d, "VIO-test-event", (r) => (r.actors[0].role = "victim")), "SCHEMA", "VIO-test-event"],
  ["decision party that does not exist", (d) => edit(d, "DEC-test-district-ruling", (r) => (r.parties = ["ACT-nobody"])), "DANGLING_REF", "DEC-test-district-ruling"],
  ["constitution provision with no bluebook parts", (d) => edit(d, "PROV-test-clause", (r) => delete r.bluebook), "SCHEMA", "PROV-test-clause"],
  ["dangling source reference", (d) => edit(d, "VIO-test-event", (r) => (r.sources = ["SRC-does-not-exist"])), "DANGLING_REF", "VIO-test-event"],
  ["dangling loophole reference", (d) => edit(d, "REM-test-fix", (r) => (r.loopholes = ["LOOP-nope"])), "DANGLING_REF", "REM-test-fix"],
  ["dangling nested actor reference", (d) => edit(d, "DEC-test-order", (r) => (r.votes[0].justice = "ACT-nobody")), "DANGLING_REF", "DEC-test-order"],
  ["reference to the wrong kind", (d) => edit(d, "VIO-test-event", (r) => (r.category = "LOOP-test-gap")), "SCHEMA", "VIO-test-event"],
  ["bluebook parts disagree with citation", (d) => edit(d, "PROV-test-clause", (r) => (r.bluebook.clause = 3)), "BLUEBOOK_MISMATCH", "PROV-test-clause"],
  ["case citation disagrees with parts", (d) => edit(d, "PROV-test-case", (r) => (r.citation = "Example v. Sample, 999 U.S. 1 (2001)")), "BLUEBOOK_MISMATCH", "PROV-test-case"],
  ["bluebook parts that cannot form a citation", (d) => edit(d, "PROV-test-clause", (r) => (r.bluebook = { clause: 2 })), "BLUEBOOK_MISMATCH", "PROV-test-clause"],
  ["payment with no sources", (d) => edit(d, "PAY-test-transfer", (r) => (r.sources = [])), "SCHEMA", "PAY-test-transfer"],
  ["payment with no payer", (d) => edit(d, "PAY-test-transfer", (r) => delete r.payer), "SCHEMA", "PAY-test-transfer"],
  ["payment with negative amount", (d) => edit(d, "PAY-test-transfer", (r) => (r.amount = -5)), "SCHEMA", "PAY-test-transfer"],
  ["payment amount without currency", (d) => edit(d, "PAY-test-transfer", (r) => delete r.currency), "SCHEMA", "PAY-test-transfer"],
  ["payment with neither amount nor undisclosed flag", (d) => edit(d, "PAY-test-transfer", (r) => { delete r.amount; delete r.currency; }), "SCHEMA", "PAY-test-transfer"],
  ["payment with bad basis", (d) => edit(d, "PAY-test-transfer", (r) => (r.basis = "hunch")), "SCHEMA", "PAY-test-transfer"],
  ["payment with dangling intermediary", (d) => edit(d, "PAY-test-transfer", (r) => (r.via = ["ACT-shell-co"])), "DANGLING_REF", "PAY-test-transfer"],
  ["payee that is not an actor", (d) => edit(d, "PAY-test-transfer", (r) => (r.payee = "SRC-test-order")), "SCHEMA", "PAY-test-transfer"],
  ["dangling reference to a payment", (d) => edit(d, "VIO-test-event", (r) => (r.payments = ["PAY-missing"])), "DANGLING_REF", "VIO-test-event"],
  ["violation with no legal_status", (d) => edit(d, "VIO-test-event", (r) => delete r.legal_status), "SCHEMA", "VIO-test-event"],
  ["violation with bad legal_status", (d) => edit(d, "VIO-test-event", (r) => (r.legal_status = "obvious")), "SCHEMA", "VIO-test-event"],
  ["court finding without a finding_source", (d) => edit(d, "VIO-test-event", (r) => (r.legal_status = "found_by_court")), "SCHEMA", "VIO-test-event"],
  ["duplicate id", (d) => cpSync(join(d, "CAT-test-category.yaml"), join(d, "copy-of-category.yaml")), "DUPLICATE_ID", "CAT-test-category"],
  ["filename does not match id", (d) => { cpSync(join(d, "ACT-test-office.yaml"), join(d, "ACT-renamed.yaml")); rmSync(join(d, "ACT-test-office.yaml")); }, "FILENAME_MISMATCH", "ACT-test-office"],
  ["unknown kind", (d) => edit(d, "CAT-test-category", (r) => (r.kind = "Rumor")), "UNKNOWN_KIND", "CAT-test-category"],
  ["file that is not valid YAML", (d) => writeFileSync(join(d, "SRC-broken.yaml"), "kind: Source\n  id: [unclosed"), "PARSE", ""],
];

describe("schemas", () => {
  test("schemas compile", async () => {
    const schemas = await loadSchemas();
    expect(Object.keys(schemas).sort()).toEqual([...KINDS].sort());
  });
});

describe("valid fixture set", () => {
  test("covers every record kind", () => {
    const kinds = readdirSync(VALID).map((f) => parse(readFileSync(join(VALID, f), "utf8")).kind);
    expect([...new Set(kinds)].sort()).toEqual([...KINDS].sort());
  });
  test("has no errors", async () => {
    const result = await validateDir(VALID);
    expect(result.errors).toEqual([]);
    expect(result.records.length).toBe(readdirSync(VALID).length);
  });
  test("CLI exits 0", () => {
    const run = Bun.spawnSync(["bun", CLI, "validate", VALID]);
    expect(run.exitCode).toBe(0);
  });
});

describe("broken fixtures are rejected", () => {
  for (const [name, mutate, code, id] of defects) {
    test(name, async () => {
      const dir = broken(mutate);
      const { errors } = await validateDir(dir);
      const hit = errors.filter((e) => e.code === code && (id === "" || e.id === id));
      expect(hit.length).toBeGreaterThan(0);
      const run = Bun.spawnSync(["bun", CLI, "validate", dir]);
      expect(run.exitCode).not.toBe(0);
    });
  }
});
