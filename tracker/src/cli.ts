#!/usr/bin/env bun
import { resolve } from "node:path";
import { validateDir } from "./validate";
import { buildAll } from "./build";

const [command, dirArg] = process.argv.slice(2);
const dir = resolve(dirArg ?? "records");

if (command === "validate") {
  const { records, errors } = await validateDir(dir);
  for (const e of errors) console.error(`${e.code.padEnd(18)} ${e.file}  ${e.message}`);
  const files = new Set(errors.map((e) => e.file)).size;
  console.log(errors.length ? `FAIL  ${errors.length} problem(s) in ${files} file(s), ${records.length} record(s) read` : `OK  ${records.length} record(s), no problems`);
  process.exit(errors.length ? 1 : 0);
} else if (command === "stats") {
  const { records } = await validateDir(dir);
  const by: Record<string, Record<string, number>> = {};
  for (const r of records) {
    const status = r.data?.verification?.status ?? "none";
    by[r.kind] ??= {};
    by[r.kind].total = (by[r.kind].total ?? 0) + 1;
    by[r.kind][status] = (by[r.kind][status] ?? 0) + 1;
  }
  console.table(by);
} else if (command === "build") {
  const { records, errors } = await validateDir(dir);
  if (errors.length) {
    console.error(`FAIL  ${errors.length} problem(s); run validate and fix them before building`);
    process.exit(1);
  }
  const out = resolve(process.argv[4] ?? "../docs");
  await buildAll(records, out);
  console.log(`OK  built ${records.length} record(s) into ${out}: vindex.html, INDEX.md, vindex.db`);
} else {
  console.error("usage: vindex validate [dir] | vindex stats [dir] | vindex build [dir] [outDir]");
  process.exit(2);
}
