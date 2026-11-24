import Ajv2020, { type ValidateFunction } from "ajv/dist/2020";
import addFormats from "ajv-formats";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, extname, join, relative } from "node:path";
import { parse } from "yaml";
import { renderBluebook } from "./bluebook";

export type Code = "PARSE" | "UNKNOWN_KIND" | "SCHEMA" | "FILENAME_MISMATCH" | "DUPLICATE_ID" | "DANGLING_REF" | "BLUEBOOK_MISMATCH" | "ORPHAN_ACTOR";
export interface Issue { file: string; id: string; code: Code; message: string }
export interface Rec { file: string; id: string; kind: string; data: any }
export interface Result { records: Rec[]; errors: Issue[] }

const SCHEMA_DIR = join(import.meta.dir, "..", "schema");
/** Any string shaped like this, anywhere in a record, is a reference to another record. */
const ID_RE = /^(CAT|VIO|LOOP|REM|DEC|PV|ACT|PROV|SRC|PAY)-[a-z0-9]+(-[a-z0-9]+)*$/;

let cache: Record<string, ValidateFunction> | undefined;

export async function loadSchemas(): Promise<Record<string, ValidateFunction>> {
  if (cache) return cache;
  const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false, strictTypes: false });
  addFormats(ajv);
  const docs = readdirSync(SCHEMA_DIR)
    .filter((f) => f.endsWith(".schema.json"))
    .map((f) => JSON.parse(readFileSync(join(SCHEMA_DIR, f), "utf8")));
  for (const doc of docs) ajv.addSchema(doc);
  const out: Record<string, ValidateFunction> = {};
  for (const doc of docs) {
    const kind = String(doc.$id).split("/").pop()!;
    if (kind === "common") continue;
    out[kind] = ajv.getSchema(doc.$id)!;
  }
  cache = out;
  return out;
}

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...walk(path));
    else if ([".yaml", ".yml"].includes(extname(name))) out.push(path);
  }
  return out;
}

function refsIn(value: unknown, found: Set<string>) {
  if (typeof value === "string") { if (ID_RE.test(value)) found.add(value); }
  else if (Array.isArray(value)) value.forEach((v) => refsIn(v, found));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => refsIn(v, found));
}

export async function validateDir(dir: string): Promise<Result> {
  const schemas = await loadSchemas();
  const records: Rec[] = [];
  const errors: Issue[] = [];

  for (const path of walk(dir)) {
    const file = relative(dir, path);
    let data: any;
    try {
      data = parse(readFileSync(path, "utf8"));
    } catch (e) {
      errors.push({ file, id: "", code: "PARSE", message: (e as Error).message.split("\n")[0] });
      continue;
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      errors.push({ file, id: "", code: "PARSE", message: "file does not hold a single record" });
      continue;
    }
    const id = typeof data.id === "string" ? data.id : "";
    const kind = typeof data.kind === "string" ? data.kind : "";
    records.push({ file, id, kind, data });

    const check = schemas[kind];
    if (!check) {
      errors.push({ file, id, code: "UNKNOWN_KIND", message: `kind "${kind}" is not one of ${Object.keys(schemas).join(", ")}` });
    } else if (!check(data)) {
      for (const err of check.errors ?? []) {
        if (err.keyword === "if") continue; // the then/else error already says what is missing
        errors.push({ file, id, code: "SCHEMA", message: `${err.instancePath || "/"} ${err.message}${err.params && "allowedValues" in err.params ? `: ${(err.params as any).allowedValues.join(", ")}` : ""}` });
      }
    }

    if (id && basename(path, extname(path)) !== id) {
      errors.push({ file, id, code: "FILENAME_MISMATCH", message: `file must be named ${id}.yaml` });
    }

    if (kind === "Provision" && data.bluebook && typeof data.bluebook === "object") {
      try {
        const rendered = renderBluebook(data.provision_type, data.bluebook);
        if (rendered !== data.citation) {
          errors.push({ file, id, code: "BLUEBOOK_MISMATCH", message: `parts render to "${rendered}" but citation says "${data.citation}"` });
        }
      } catch (e) {
        errors.push({ file, id, code: "BLUEBOOK_MISMATCH", message: (e as Error).message });
      }
    }
  }

  const byId = new Map<string, Rec[]>();
  for (const rec of records) if (rec.id) byId.set(rec.id, [...(byId.get(rec.id) ?? []), rec]);
  for (const [id, recs] of byId) {
    if (recs.length > 1) {
      for (const rec of recs) errors.push({ file: rec.file, id, code: "DUPLICATE_ID", message: `id also used in ${recs.filter((r) => r !== rec).map((r) => r.file).join(", ")}` });
    }
  }

  const referenced = new Set<string>();
  for (const rec of records) {
    const found = new Set<string>();
    const { id: _own, ...rest } = rec.data;
    refsIn(rest, found);
    for (const ref of found) {
      if (!byId.has(ref)) errors.push({ file: rec.file, id: rec.id, code: "DANGLING_REF", message: `${ref} does not exist` });
      if (ref !== rec.id) referenced.add(ref);
    }
  }

  // No one is listed for doing nothing: every person or institution must be named by some other record.
  for (const rec of records) {
    if (rec.kind === "Actor" && rec.id && !referenced.has(rec.id)) {
      errors.push({ file: rec.file, id: rec.id, code: "ORPHAN_ACTOR", message: "no other record refers to this actor; remove it or link it" });
    }
  }

  return { records, errors };
}
