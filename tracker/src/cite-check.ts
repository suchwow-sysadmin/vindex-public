#!/usr/bin/env bun
/**
 * Stage one of citation verification: fetch a Provision's primary source and confirm
 * that its text_excerpt appears in the fetched page.
 *
 *   bun src/cite-check.ts records            re-check every cited Provision; exit 1 if any excerpt is missing
 *   bun src/cite-check.ts records --all      also try draft Provisions (report only)
 *   bun src/cite-check.ts records --write    promote draft Provisions whose excerpt is found to "cited",
 *                                            and stamp the Source with retrieval date and content hash
 *
 * This never writes "verified". That status belongs to a human reviewer.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseDocument } from "yaml";
import { validateDir } from "./validate";

const args = process.argv.slice(2);
const dir = resolve(args.find((a) => !a.startsWith("--")) ?? "records");
const write = args.includes("--write");
const all = args.includes("--all") || write;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", sect: "§", mdash: "—", ndash: "–", rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"' };

/** Reduce HTML or plain text to comparable prose: no tags, straight quotes, single spaces. */
export function normalize(input: string): string {
  return input
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m)
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

const pages = new Map<string, { ok: boolean; status: number; sha256: string; text: string }>();
async function fetchPage(url: string) {
  if (pages.has(url)) return pages.get(url)!;
  let page = { ok: false, status: 0, sha256: "", text: "" };
  try {
    const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (compatible; citation-checker)" }, signal: AbortSignal.timeout(30_000) });
    const body = Buffer.from(await res.arrayBuffer());
    page = { ok: res.ok, status: res.status, sha256: createHash("sha256").update(body).digest("hex"), text: normalize(body.toString("utf8")) };
  } catch {
    /* network failure is reported as status 0 */
  }
  pages.set(url, page);
  return page;
}

function patch(file: string, edits: [string[], unknown][]) {
  const path = join(dir, file);
  const doc = parseDocument(readFileSync(path, "utf8"));
  for (const [keys, value] of edits) doc.setIn(keys, value);
  writeFileSync(path, doc.toString({ lineWidth: 100 }));
}

if (import.meta.main) {
  const { records, errors } = await validateDir(dir);
  if (errors.length) {
    console.error("records do not validate; run `vindex validate` first");
    process.exit(2);
  }
  const byId = new Map(records.map((r) => [r.id, r]));
  const today = new Date().toISOString().slice(0, 10);
  let failures = 0;
  const rows: Record<string, string>[] = [];

  for (const rec of records.filter((r) => r.kind === "Provision")) {
    const status: string = rec.data.verification.status;
    if (status === "draft" && !all) continue;
    const source = byId.get(rec.data.primary_source);
    const excerpt: string | undefined = rec.data.text_excerpt;
    if (!source || !excerpt) {
      rows.push({ id: rec.id, was: status, result: "SKIPPED no primary_source or text_excerpt", sha256: "" });
      continue;
    }
    const page = await fetchPage(source.data.url);
    const found = page.ok && page.text.includes(normalize(excerpt));
    const result = !page.ok ? `FETCH FAILED (HTTP ${page.status})` : found ? "FOUND" : "EXCERPT NOT IN PAGE";
    const drift = found && source.data.content_sha256 && source.data.content_sha256 !== page.sha256 ? " (page bytes changed since last stamp)" : "";
    rows.push({ id: rec.id, was: status, result: result + drift, sha256: page.sha256.slice(0, 12) });
    if (!found && status !== "draft") failures++;

    if (write && found && status === "draft") {
      patch(source.file, [[["retrieved_on"], today], [["content_sha256"], page.sha256], [["verification", "status"], "cited"]]);
      patch(rec.file, [[["verification", "status"], "cited"]]);
    }
  }
  console.table(rows);
  console.log(failures ? `FAIL  ${failures} cited provision(s) no longer match their source` : "OK  every cited provision matches its source");
  process.exit(failures ? 1 : 0);
}
