/**
 * Render structured Bluebook parts to a citation string.
 * The validator compares this against a record's `citation`, so the two can never drift.
 * Italics are not represented: records hold plain text.
 */
type Parts = Record<string, unknown>;

const ROMAN: [number, string][] = [[10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];

export function roman(n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > 39) throw new Error(`cannot write ${n} as a Roman numeral`);
  let out = "";
  for (const [value, glyph] of ROMAN) while (n >= value) { out += glyph; n -= value; }
  return out;
}

function need<T>(parts: Parts, key: string): T {
  const v = parts[key];
  if (v === undefined || v === null || v === "") throw new Error(`bluebook.${key} is required for this citation`);
  return v as T;
}

function constitution(p: Parts): string {
  let out: string;
  if (p.article !== undefined && p.amendment !== undefined) throw new Error("give bluebook.article or bluebook.amendment, not both");
  if (p.article !== undefined) out = `U.S. Const. art. ${roman(p.article as number)}`;
  else if (p.amendment !== undefined) out = `U.S. Const. amend. ${roman(p.amendment as number)}`;
  else throw new Error("a constitution citation needs bluebook.article or bluebook.amendment");
  if (p.clause !== undefined && p.section === undefined) throw new Error("bluebook.clause needs bluebook.section");
  if (p.section !== undefined) out += `, § ${p.section}`;
  if (p.clause !== undefined) out += `, cl. ${p.clause}`;
  return out;
}

function statute(p: Parts): string {
  const title = need<number>(p, "title");
  const code = (p.code as string | undefined) ?? "U.S.C.";
  if (p.chapter !== undefined) {
    if (p.sections !== undefined) throw new Error("give bluebook.chapter or bluebook.sections, not both");
    return `${title} ${code} ch. ${p.chapter}`;
  }
  const from = need<string>(p, "sections");
  if (p.sections_to !== undefined) return `${title} ${code} §§ ${from}–${p.sections_to}`;
  return `${title} ${code} § ${from}`;
}

function caseCite(p: Parts): string {
  const name = need<string>(p, "case_name");
  const volume = need<number>(p, "volume");
  const reporter = need<string>(p, "reporter");
  const page = need<number>(p, "page");
  const year = need<number>(p, "year");
  const paren = p.court ? `${p.court} ${year}` : `${year}`;
  return `${name}, ${volume} ${reporter} ${page} (${paren})`;
}

export function renderBluebook(type: string, parts: Parts): string {
  if (type === "constitution") return constitution(parts);
  if (type === "statute") return statute(parts);
  if (type === "case") return caseCite(parts);
  throw new Error(`no Bluebook renderer for provision_type "${type}"`);
}
