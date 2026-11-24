import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateDir } from "../src/validate";
import { buildAll } from "../src/build";

const FIXTURES = join(import.meta.dir, "fixtures", "valid");

async function built() {
  const out = mkdtempSync(join(tmpdir(), "vindex-build-"));
  const { records } = await validateDir(FIXTURES);
  await buildAll(records, out);
  return { out, records };
}

describe("build", () => {
  test("database holds one row per record and every reference as a link", async () => {
    const { out, records } = await built();
    const db = new Database(join(out, "vindex.db"), { readonly: true });
    const n = db.query("select count(*) as n from records").get() as { n: number };
    expect(n.n).toBe(records.length);
    const vio = records.find((r) => r.kind === "Violation")!;
    const links = db.query("select to_id from links where from_id = ?").all(vio.id) as { to_id: string }[];
    for (const ref of vio.data.sources) expect(links.map((l) => l.to_id)).toContain(ref);
    const row = db.query("select kind, title, status, legal_status from records where id = ?").get(vio.id) as any;
    expect(row).toEqual({ kind: "Violation", title: vio.data.title, status: vio.data.verification.status, legal_status: vio.data.legal_status });
  });

  test("index lists every record id", async () => {
    const { out, records } = await built();
    const md = readFileSync(join(out, "INDEX.md"), "utf8");
    for (const r of records) expect(md).toContain(r.id);
  });

  test("html page carries every record, loads nothing from the network, and escapes markup", async () => {
    const { out, records } = await built();
    const html = readFileSync(join(out, "vindex.html"), "utf8");
    for (const r of records) expect(html).toContain(r.id);
    expect(html).not.toMatch(/<script[^>]+src=/i);
    expect(html).not.toMatch(/<link[^>]+href=["']https?:/i);
    // embedded data must not be able to close the script tag
    const data = html.split('<script id="data" type="application/json">')[1].split("</script>")[0];
    expect(data).not.toContain("<");
  });
});
