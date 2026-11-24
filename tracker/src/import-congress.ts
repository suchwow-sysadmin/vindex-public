// Import every sitting member of Congress as an Actor record.
//
// Reads the House Clerk's MemberData.xml and the Senate's senators_cfm.xml, writes one Actor per
// member plus one Source per list. Deterministic: the same two input files always give the same
// records. Rerun it when a new Congress is seated (the 120th on 2027-01-03).
//
//   bun src/import-congress.ts --raw <dir> [--fetch] [--retrieved-on YYYY-MM-DD] [--records records]
//
// --fetch   download both lists into <dir> first (plain GET, honest User-Agent, no workarounds).
//           A host that refuses is reported as a gap and nothing is written for that list.
// Without --fetch the script reads house.xml and senate.xml already saved in <dir>.
// By default it writes only members some other record already refers to (no one is listed for doing
// nothing); --all writes every seated member.
//
// Rules it keeps: records stay `draft`; an existing record that this script did not write is never
// edited (the new member gets the state added to the id, and the collision is reported); a record
// the script wrote earlier (matched by Bioguide ID in its notes) is rewritten, so reruns are safe.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse, stringify } from "yaml";

export const HOUSE_URL = "https://clerk.house.gov/xml/lists/MemberData.xml";
export const SENATE_URL = "https://www.senate.gov/general/contact_information/senators_cfm.xml";
const HOUSE_BODY = "United States House of Representatives";
const SENATE_BODY = "United States Senate";

export interface Member {
  chamber: "House" | "Senate";
  bioguide: string;
  name: string;
  first: string;
  last: string;
  title: string;
  party: string;
  state: string; // postal code
  stateName?: string;
  district?: string; // House only, as the list gives it
  senateClass?: string;
  start?: string; // ISO date, only when the list states one
}
export interface Vacancy { chamber: "House"; seat: string; state: string; district: string }
export interface Parsed { members: Member[]; vacancies: Vacancy[]; congress?: string; publishedOn?: string }

// ---------- parsing ----------

const entities: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'" };
function decode(s: string): string {
  return s
    .replace(/&(amp|lt|gt|quot|apos);/g, (m) => entities[m])
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}
/** Text of the first <tag>…</tag> in xml, whitespace-collapsed; "" when missing or empty. */
function tag(xml: string, name: string): string {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`));
  return m ? decode(m[1]).replace(/\s+/g, " ").trim() : "";
}
function attr(xml: string, name: string, attribute: string): string {
  const m = xml.match(new RegExp(`<${name}\\s[^>]*?${attribute}="([^"]*)"`));
  return m ? decode(m[1]) : "";
}
function blocks(xml: string, name: string): string[] {
  return [...xml.matchAll(new RegExp(`<${name}>[\\s\\S]*?</${name}>`, "g"))].map((m) => m[0]);
}
function isoFromCompact(d: string): string | undefined {
  return /^\d{8}$/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : undefined;
}
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function isoFromLong(s: string): string | undefined {
  const m = s.match(/^([A-Za-z]+)\s+(\d{1,2}),\s+(\d{4})$/);
  const i = m ? MONTHS.indexOf(m[1]) : -1;
  return m && i >= 0 ? `${m[3]}-${String(i + 1).padStart(2, "0")}-${m[2].padStart(2, "0")}` : undefined;
}

export function parseHouse(xml: string): Parsed {
  const members: Member[] = [];
  const vacancies: Vacancy[] = [];
  for (const block of blocks(xml, "member")) {
    const bioguide = tag(block, "bioguideID");
    const seat = tag(block, "statedistrict");
    const state = attr(block, "state", "postal-code");
    const district = tag(block, "district");
    if (!bioguide) { vacancies.push({ chamber: "House", seat, state, district }); continue; }
    const district_ = district;
    const title = district_ === "Delegate" ? "Delegate" : district_ === "Resident Commissioner" ? "Resident Commissioner" : "Representative";
    members.push({
      chamber: "House",
      bioguide,
      name: tag(block, "official-name") || `${tag(block, "firstname")} ${tag(block, "lastname")}`.trim(),
      first: tag(block, "firstname"),
      last: tag(block, "lastname"),
      title,
      party: tag(block, "party"),
      state,
      stateName: tag(block, "state-fullname"),
      district: district_,
      start: isoFromCompact(attr(block, "sworn-date", "date")),
    });
  }
  return {
    members,
    vacancies,
    congress: tag(xml, "congress-num") || undefined,
    publishedOn: isoFromLong(attr(xml, "MemberData", "publish-date")),
  };
}

export function parseSenate(xml: string): Parsed {
  const members: Member[] = blocks(xml, "member").map((block) => {
    const first = tag(block, "first_name");
    const last = tag(block, "last_name");
    return {
      chamber: "Senate" as const,
      bioguide: tag(block, "bioguide_id"),
      name: `${first} ${last}`.trim(),
      first,
      last,
      title: "Senator",
      party: tag(block, "party"),
      state: tag(block, "state"),
      senateClass: tag(block, "class"),
    };
  });
  const updated = tag(xml, "last_updated").slice(0, 10);
  return { members, vacancies: [], publishedOn: /^\d{4}-\d{2}-\d{2}$/.test(updated) ? updated : undefined };
}

// ---------- ids ----------

/** Lowercase ASCII kebab: diacritics folded, apostrophes dropped, other punctuation becomes a hyphen. */
export function slug(s: string): string {
  return s
    .normalize("NFD").replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
export const baseId = (m: Member) => `ACT-${slug(`${m.first} ${m.last}`)}`;

export interface Collision {
  id: string; // the id finally used
  bioguide: string;
  name: string;
  with: string; // what it collided with
}

/**
 * Pick an id for every member. `existing` maps ids already on disk to the Bioguide ID in their notes
 * ("" when the record was not written by this script). A base id gets the state added when two
 * members share it or when a record this script did not write already holds it.
 */
export function assignIds(members: Member[], existing: Map<string, string>): { ids: Map<string, string>; collisions: Collision[] } {
  const byBase = new Map<string, Member[]>();
  for (const m of members) byBase.set(baseId(m), [...(byBase.get(baseId(m)) ?? []), m]);
  const ids = new Map<string, string>();
  const collisions: Collision[] = [];
  const taken = new Set<string>();
  const foreign = (id: string, m: Member) => existing.has(id) && existing.get(id) !== m.bioguide;

  const sorted = [...members].sort((a, b) => a.bioguide.localeCompare(b.bioguide));
  for (const m of sorted) {
    const base = baseId(m);
    const sameName = byBase.get(base)!.length > 1;
    const clash = foreign(base, m);
    let id = base;
    let why = "";
    if (sameName || clash) {
      id = `${base}-${slug(m.state)}`;
      why = sameName
        ? `${base} (also ${byBase.get(base)!.filter((x) => x !== m).map((x) => x.bioguide).join(", ")})`
        : `${base} (existing record not written by this import)`;
    }
    // last resort: same name and same state, or the state id is itself taken
    if (taken.has(id) || foreign(id, m)) {
      const wider = `${id}-${m.bioguide.toLowerCase()}`;
      why += `${why ? "; " : ""}${id} also taken`;
      id = wider;
    }
    taken.add(id);
    ids.set(m.bioguide, id);
    if (why) collisions.push({ id, bioguide: m.bioguide, name: m.name, with: why });
  }
  return { ids, collisions };
}

// ---------- records ----------

const sha256 = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

export interface SourceInput { id: string; title: string; url: string; publisher: string; publishedOn?: string; retrievedOn: string; sha256: string }

export function sourceRecord(s: SourceInput) {
  return {
    kind: "Source",
    id: s.id,
    title: s.title,
    url: s.url,
    source_type: "government_publication",
    publisher: s.publisher,
    ...(s.publishedOn ? { published_on: s.publishedOn } : {}),
    retrieved_on: s.retrievedOn,
    content_sha256: s.sha256,
    verification: { status: "cited" },
  };
}

export function actorRecord(m: Member, id: string, sourceId: string, congress: string) {
  const places =
    m.chamber === "House"
      ? [`State: ${m.stateName || m.state} (${m.state}).`, `District: ${m.district}.`]
      : [`State: ${m.state}.`, ...(m.senateClass ? [`${m.senateClass}.`] : [])];
  const notes = [
    `Member of the ${congress} Congress, as listed by the ${m.chamber === "House" ? "House Clerk" : "Senate"}.`,
    ...places,
    `Party: ${m.party || "not stated"}.`,
    `Bioguide ID: ${m.bioguide}.`,
    "Listed because every officeholder in scope gets a record. This is not a finding about conduct.",
  ].join(" ");
  return {
    kind: "Actor",
    id,
    name: m.name,
    actor_type: "person",
    offices: [
      {
        title: m.title,
        body: m.chamber === "House" ? HOUSE_BODY : SENATE_BODY,
        branch: "legislative",
        ...(m.start ? { start: m.start } : {}),
      },
    ],
    sources: [sourceId],
    notes,
    verification: { status: "draft" },
  };
}

const toYaml = (o: unknown) => stringify(o, { lineWidth: 0 });

/** Bioguide IDs mentioned in notes of Actor files already on disk, keyed by id. */
/** Actor ids that some non-actor record mentions as a value (the records that would link to a member). */
function referencedActorIds(recordsDir: string): Set<string> {
  const out = new Set<string>();
  if (!existsSync(recordsDir)) return out;
  for (const f of new Bun.Glob("**/*.yaml").scanSync(recordsDir)) {
    if (f.startsWith("actors/")) continue;
    const text = readFileSync(join(recordsDir, f), "utf8");
    for (const m of text.matchAll(/\bACT-[a-z0-9]+(?:-[a-z0-9]+)*\b/g)) out.add(m[0]);
  }
  return out;
}

function readExisting(actorsDir: string): Map<string, string> {
  const out = new Map<string, string>();
  if (!existsSync(actorsDir)) return out;
  for (const f of new Bun.Glob("*.yaml").scanSync(actorsDir)) {
    let data: any;
    try { data = parse(readFileSync(join(actorsDir, f), "utf8")); } catch { continue; }
    const id = typeof data?.id === "string" ? data.id : f.replace(/\.yaml$/, "");
    const m = typeof data?.notes === "string" ? data.notes.match(/Bioguide ID: ([A-Z]\d{6})\./) : null;
    out.set(id, m ? m[1] : "");
  }
  return out;
}

export interface ImportReport {
  house: { listed: number; seated: number };
  senate: { listed: number; seated: number };
  vacancies: Vacancy[];
  collisions: Collision[];
  written: number;
  skipped: number;
  congress: string;
}

export interface ImportInput {
  houseXml: Uint8Array;
  senateXml: Uint8Array;
  recordsDir: string;
  retrievedOn: string;
  /** Write every seated member. Default false: only members some other record already refers to. */
  all?: boolean;
}

export function runImport(input: ImportInput): ImportReport {
  const dec = new TextDecoder();
  const house = parseHouse(dec.decode(input.houseXml));
  const senate = parseSenate(dec.decode(input.senateXml));
  const congress = house.congress ? `${house.congress}${ord(house.congress)}` : "current";
  const members = [...house.members, ...senate.members];

  const bio = new Map<string, Member>();
  for (const m of members) {
    if (!m.bioguide) throw new Error(`member without a Bioguide ID: ${m.name}`);
    if (bio.has(m.bioguide)) throw new Error(`Bioguide ID ${m.bioguide} appears twice (${bio.get(m.bioguide)!.name}, ${m.name})`);
    bio.set(m.bioguide, m);
  }

  const actorsDir = join(input.recordsDir, "actors");
  const sourcesDir = join(input.recordsDir, "sources");
  mkdirSync(actorsDir, { recursive: true });
  mkdirSync(sourcesDir, { recursive: true });

  const srcHouse: SourceInput = {
    id: `SRC-house-clerk-member-data-${input.retrievedOn}`,
    title: `Member Data, ${congress} Congress (Office of the Clerk)`,
    url: HOUSE_URL,
    publisher: "Office of the Clerk, U.S. House of Representatives",
    publishedOn: house.publishedOn,
    retrievedOn: input.retrievedOn,
    sha256: sha256(input.houseXml),
  };
  const srcSenate: SourceInput = {
    id: `SRC-senate-senators-xml-${input.retrievedOn}`,
    title: "Senators of the Congress, contact information XML (U.S. Senate)",
    url: SENATE_URL,
    publisher: "United States Senate",
    publishedOn: senate.publishedOn,
    retrievedOn: input.retrievedOn,
    sha256: sha256(input.senateXml),
  };
  writeFileSync(join(sourcesDir, `${srcHouse.id}.yaml`), toYaml(sourceRecord(srcHouse)));
  writeFileSync(join(sourcesDir, `${srcSenate.id}.yaml`), toYaml(sourceRecord(srcSenate)));

  const { ids, collisions } = assignIds(members, readExisting(actorsDir));
  const wanted = input.all ? null : referencedActorIds(input.recordsDir);
  let written = 0;
  for (const m of members) {
    const id = ids.get(m.bioguide)!;
    if (wanted && !wanted.has(id)) continue;
    const src = m.chamber === "House" ? srcHouse.id : srcSenate.id;
    writeFileSync(join(actorsDir, `${id}.yaml`), toYaml(actorRecord(m, id, src, congress)));
    written++;
  }
  collisions.sort((a, b) => a.id.localeCompare(b.id));
  return {
    house: { listed: house.members.length + house.vacancies.length, seated: house.members.length },
    senate: { listed: senate.members.length, seated: senate.members.length },
    vacancies: house.vacancies,
    collisions,
    written,
    skipped: members.length - written,
    congress,
  };
}

function ord(n: string): string {
  const k = Number(n);
  if (k % 100 >= 11 && k % 100 <= 13) return "th";
  return ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[k % 10] ?? "th";
}

// ---------- CLI ----------

async function fetchTo(url: string, path: string): Promise<{ ok: true } | { ok: false; why: string }> {
  try {
    const res = await fetch(url, { headers: { "User-Agent": "vindex-tracker-import-congress/0.1" }, redirect: "follow" });
    if (!res.ok) return { ok: false, why: `HTTP ${res.status}` };
    writeFileSync(path, new Uint8Array(await res.arrayBuffer()));
    return { ok: true };
  } catch (e) {
    return { ok: false, why: (e as Error).message };
  }
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

if (import.meta.main) {
  const raw = arg("raw");
  const retrievedOn = arg("retrieved-on") ?? new Date().toISOString().slice(0, 10);
  const recordsDir = arg("records") ?? join(import.meta.dir, "..", "records");
  if (!raw) { console.error("usage: bun src/import-congress.ts --raw <dir> [--fetch] [--retrieved-on YYYY-MM-DD] [--records dir] [--all]"); process.exit(2); }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(retrievedOn)) { console.error("--retrieved-on must be YYYY-MM-DD"); process.exit(2); }
  mkdirSync(raw, { recursive: true });
  const housePath = join(raw, "house.xml");
  const senatePath = join(raw, "senate.xml");
  if (process.argv.includes("--fetch")) {
    const gaps: string[] = [];
    for (const [label, url, path] of [["House", HOUSE_URL, housePath], ["Senate", SENATE_URL, senatePath]] as const) {
      const r = await fetchTo(url, path);
      if (!r.ok) gaps.push(`${label}: ${url} refused or failed (${r.why})`);
    }
    if (gaps.length) { console.error(`GAP, nothing imported:\n${gaps.join("\n")}`); process.exit(1); }
  }
  if (!existsSync(housePath) || !existsSync(senatePath)) { console.error(`missing house.xml or senate.xml in ${raw}`); process.exit(1); }
  const r = runImport({ houseXml: readFileSync(housePath), senateXml: readFileSync(senatePath), recordsDir, retrievedOn, all: process.argv.includes("--all") });
  console.log(`Congress: ${r.congress}`);
  console.log(`House: ${r.house.seated} seated of ${r.house.listed} seats listed`);
  console.log(`Senate: ${r.senate.seated} seated`);
  console.log(`Actor records written: ${r.written} (members another record refers to${process.argv.includes("--all") ? "; --all: every member" : ""}); not written: ${r.skipped}`);
  for (const v of r.vacancies) console.log(`Vacant: ${v.seat} (${v.state}, ${v.district})`);
  for (const c of r.collisions) console.log(`Collision: ${c.id} <- ${c.name} [${c.bioguide}] vs ${c.with}`);
}
