import { Database } from "bun:sqlite";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Rec } from "./validate";

/** Plain-language names for each record type, in the order readers meet them. */
export const KINDS: [kind: string, plural: string, blurb: string][] = [
  ["Violation", "Violations", "An act by an official, traced to the law it is said to break."],
  ["Category", "Categories", "The kind of violation: emoluments, impoundment, and so on."],
  ["Actor", "People and institutions", "Officeholders and the bodies they act through."],
  ["Provision", "Laws", "Constitutional clauses, statutes and cases, quoted from the primary text."],
  ["Loophole", "Loopholes", "The gap in the law that let the act happen."],
  ["Remediation", "Fixes", "A proposed change that would close a loophole."],
  ["Decision", "Court decisions", "Court rulings, including Supreme Court emergency orders."],
  ["PrecedentViolation", "Breaks with precedent", "A ruling recorded next to the precedent it departs from."],
  ["Payment", "Payments", "Money moving from a payer to a payee, through any intermediaries."],
  ["Source", "Sources", "The documents everything rests on, hashed when retrieved."],
];

const ID_RE = /^(CAT|VIO|LOOP|REM|DEC|PV|ACT|PROV|SRC|PAY)-[a-z0-9]+(-[a-z0-9]+)*$/;

export function titleOf(r: Rec): string {
  const d = r.data ?? {};
  return String(d.title ?? d.name ?? d.case_name ?? d.citation ?? r.id);
}

function linksOf(value: unknown, field: string, out: [string, string][]) {
  if (typeof value === "string") { if (ID_RE.test(value)) out.push([field, value]); }
  else if (Array.isArray(value)) value.forEach((v) => linksOf(v, field, out));
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) linksOf(v, field || k, out);
}

function refs(r: Rec): [string, string][] {
  const out: [string, string][] = [];
  for (const [k, v] of Object.entries(r.data ?? {})) if (k !== "id") linksOf(v, k, out);
  return out;
}

export function buildDb(records: Rec[], path: string) {
  rmSync(path, { force: true });
  const db = new Database(path, { create: true });
  db.run(`create table records (id text primary key, kind text not null, title text not null,
    status text, legal_status text, date text, file text not null, json text not null)`);
  db.run(`create table links (from_id text not null, field text not null, to_id text not null)`);
  db.run(`create index links_to on links(to_id)`);
  const rec = db.prepare("insert into records values (?,?,?,?,?,?,?,?)");
  const link = db.prepare("insert into links values (?,?,?)");
  db.transaction(() => {
    for (const r of records) {
      const d = r.data ?? {};
      rec.run(r.id, r.kind, titleOf(r), d.verification?.status ?? null, d.legal_status ?? null,
        d.date_occurred ?? d.decision_date ?? d.date ?? d.published_on ?? null, r.file, JSON.stringify(d));
      for (const [field, to] of refs(r)) link.run(r.id, field, to);
    }
  })();
  db.close();
}

export function buildIndex(records: Rec[]): string {
  const byKind = (k: string) => records.filter((r) => r.kind === k).sort((a, b) => a.id.localeCompare(b.id));
  const lines = [
    "# VINDEX index",
    "",
    "Generated from the records by `bun run build`. Don't edit this file by hand; edit the records and rebuild.",
    "Definitions of every term are in [GUIDE.md](GUIDE.md).",
    "",
    "| Type | Count |",
    "|---|---|",
    ...KINDS.map(([k, plural]) => `| ${plural} | ${byKind(k).length} |`),
    "",
  ];
  for (const [k, plural, blurb] of KINDS) {
    const rs = byKind(k);
    if (!rs.length) continue;
    lines.push(`## ${plural}`, "", blurb, "");
    for (const r of rs) {
      const d = r.data;
      const extra = k === "Category" ? ` — ${d.focus}`
        : k === "Violation" ? ` — ${d.date_occurred}, ${d.legal_status}`
        : k === "Actor" && d.offices?.[0] ? ` — ${d.offices[0].title}`
        : k === "Provision" ? ` — ${d.citation}` : "";
      lines.push(`- \`${r.id}\` ${titleOf(r)}${extra} _(${d.verification?.status ?? "no status"})_`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

export function buildHtml(records: Rec[]): string {
  const data = records.map((r) => ({ id: r.id, kind: r.kind, title: titleOf(r), data: r.data }));
  // Escape every "<" so the embedded data can never close the script tag.
  const json = JSON.stringify({ kinds: KINDS, records: data }).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>VINDEX Record Browser</title>
<style>
:root{--bg:#fbfaf7;--fg:#1d1d1f;--muted:#5f6368;--line:#dcdad3;--card:#fff;--accent:#1f5fbf;--draft:#8a5a00;--cited:#1f5fbf;--verified:#1d7a3a}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#15161a;--fg:#ececec;--muted:#a0a3a8;--line:#2e3036;--card:#1d1f24;--accent:#7fb0ff;--draft:#e0b25c;--cited:#7fb0ff;--verified:#6fcf8b}}
:root[data-theme="dark"]{--bg:#15161a;--fg:#ececec;--muted:#a0a3a8;--line:#2e3036;--card:#1d1f24;--accent:#7fb0ff;--draft:#e0b25c;--cited:#7fb0ff;--verified:#6fcf8b}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,-apple-system,Segoe UI,sans-serif}
header{padding:20px 16px 8px;max-width:1100px;margin:auto}h1{margin:0;font-size:24px}header p{margin:4px 0 0;color:var(--muted)}
.bar{display:flex;flex-wrap:wrap;gap:8px;padding:8px 16px;max-width:1100px;margin:auto}
input,select{font:inherit;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--fg)}input{flex:1 1 240px}
main{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:16px;padding:8px 16px 40px;max-width:1100px;margin:auto}
@media (max-width:760px){main{grid-template-columns:1fr}}
ul{list-style:none;margin:0;padding:0}li button{all:unset;display:block;width:100%;box-sizing:border-box;cursor:pointer;padding:10px 12px;border-bottom:1px solid var(--line)}
li button:hover,li button[aria-current]{background:var(--card)}.k{color:var(--muted);font-size:13px}
.badge{font-size:12px;padding:1px 6px;border-radius:6px;border:1px solid currentColor;margin-left:6px}
.draft{color:var(--draft)}.cited{color:var(--cited)}.verified{color:var(--verified)}
#detail{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px;align-self:start;position:sticky;top:12px;overflow-wrap:anywhere}
#detail h2{margin:0 0 4px;font-size:20px}dl{margin:12px 0 0}dt{font-weight:600;margin-top:10px;font-size:14px;color:var(--muted)}dd{margin:2px 0 0}
a{color:var(--accent);cursor:pointer}.count{color:var(--muted);padding:0 16px;max-width:1100px;margin:auto;font-size:14px}
</style></head><body>
<header><h1>VINDEX</h1><p>Every record in the tracker. Click a record to read it; click any linked id to follow it.</p></header>
<div class="bar"><input id="q" type="search" placeholder="Search names, laws, dates, anything" aria-label="Search">
<select id="kind" aria-label="Record type"><option value="">All types</option></select>
<select id="status" aria-label="Verification"><option value="">Any verification</option><option>draft</option><option>cited</option><option>verified</option></select></div>
<p class="count" id="count"></p>
<main><ul id="list"></ul><section id="detail"><p class="k">Pick a record on the left.</p></section></main>
<script id="data" type="application/json">${json}</script>
<script>
const {kinds,records}=JSON.parse(document.getElementById("data").textContent);
const byId=new Map(records.map(r=>[r.id,r]));const label=Object.fromEntries(kinds.map(k=>[k[0],k[1]]));
const ID=/^(CAT|VIO|LOOP|REM|DEC|PV|ACT|PROV|SRC|PAY)-[a-z0-9]+(-[a-z0-9]+)*$/;
const el=(t,a={},...c)=>{const e=document.createElement(t);for(const[k,v]of Object.entries(a))k==="class"?e.className=v:e.setAttribute(k,v);for(const x of c)e.append(x);return e};
const kindSel=document.getElementById("kind");for(const[k,p]of kinds)kindSel.append(el("option",{value:k},p));
const text=r=>JSON.stringify(r).toLowerCase();
function badge(s){return s?el("span",{class:"badge "+s},s):""}
function value(v){
  if(typeof v==="string"&&ID.test(v)&&byId.has(v)){const a=el("a",{href:"#"+v},v);return a}
  if(Array.isArray(v)){const u=el("ul");for(const x of v)u.append(el("li",{},value(x)));return u}
  if(v&&typeof v==="object"){const d=el("dl");for(const[k,x]of Object.entries(v)){d.append(el("dt",{},k.replace(/_/g," ")),el("dd",{},value(x)))}return d}
  return document.createTextNode(String(v));
}
function show(id){
  const r=byId.get(id);const d=document.getElementById("detail");d.replaceChildren();if(!r)return;
  d.append(el("p",{class:"k"},label[r.kind]||r.kind," · ",r.id),el("h2",{},r.title,badge(r.data.verification&&r.data.verification.status)));
  const dl=el("dl");for(const[k,v]of Object.entries(r.data)){if(["kind","id"].includes(k))continue;dl.append(el("dt",{},k.replace(/_/g," ")),el("dd",{},value(v)))}
  const back=records.filter(x=>x.id!==id&&text(x.data).includes('"'+id.toLowerCase()+'"'));
  if(back.length){const u=el("ul");for(const x of back)u.append(el("li",{},value(x.id)," ",x.title));dl.append(el("dt",{},"referenced by"),el("dd",{},u))}
  d.append(dl);for(const b of document.querySelectorAll("#list button"))b.toggleAttribute("aria-current",b.dataset.id===id);
}
function render(){
  const q=document.getElementById("q").value.toLowerCase().trim(),k=kindSel.value,s=document.getElementById("status").value;
  const hits=records.filter(r=>(!k||r.kind===k)&&(!s||(r.data.verification&&r.data.verification.status)===s)&&(!q||text(r).includes(q)));
  const list=document.getElementById("list");list.replaceChildren();
  for(const r of hits){const b=el("button",{"data-id":r.id},el("div",{},r.title,badge(r.data.verification&&r.data.verification.status)),el("div",{class:"k"},(label[r.kind]||r.kind)+" · "+r.id));b.onclick=()=>{location.hash=r.id};list.append(el("li",{},b))}
  document.getElementById("count").textContent=hits.length+" of "+records.length+" records";
}
for(const id of["q","kind","status"])document.getElementById(id).addEventListener("input",render);
addEventListener("hashchange",()=>show(decodeURIComponent(location.hash.slice(1))));
render();if(location.hash)show(decodeURIComponent(location.hash.slice(1)));
</script></body></html>
`;
}

export async function buildAll(records: Rec[], outDir: string) {
  mkdirSync(outDir, { recursive: true });
  buildDb(records, join(outDir, "vindex.db"));
  writeFileSync(join(outDir, "INDEX.md"), buildIndex(records));
  writeFileSync(join(outDir, "vindex.html"), buildHtml(records));
}
