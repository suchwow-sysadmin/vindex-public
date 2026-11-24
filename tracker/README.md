# VINDEX tracker

Records of constitutional violations, the loopholes that allowed them, and proposed fixes. One data model covers both the constitutional tracker and the Supreme Court tracker.

The data is plain YAML in git. You can read every record without this tooling. The tooling exists to refuse bad records.

## Quick start

```bash
cd tracker
bun install
bun test                              # the rules, as tests
bun src/cli.ts validate records       # exit 0 when every record is sound
bun src/cli.ts stats records          # counts by kind and verification status
bun src/cite-check.ts records         # re-fetch primary sources for cited provisions
```

## The model

One file per record, in `records/`, named `<id>.yaml`.

| Kind | Id prefix | What it is |
|---|---|---|
| `Violation` | `VIO-` | One act: who, when, what law, which loophole, what sources |
| `Loophole` | `LOOP-` | The gap that made the act possible |
| `Remediation` | `REM-` | A proposed fix for one or more loopholes |
| `Decision` | `DEC-` | A court order or opinion, with votes and dissents. No `court` field means the Supreme Court; a lower court sets `court` and `court_name`, and may list `judges` |
| `PrecedentViolation` | `PV-` | A decision set against the precedent it breaks |
| `Actor` | `ACT-` | A person or institution, with offices held and dates |
| `Provision` | `PROV-` | A constitutional clause, statute, or case, as Bluebook parts |
| `Payment` | `PAY-` | Money moving from a payer to a payee, through any intermediaries, with amount, date, and basis |
| `Source` | `SRC-` | A URL with retrieval date, content hash, and archive link |
| `Category` | `CAT-` | The taxonomy from PRD-VINDEX |

The chain a reader follows is **violation → person → law**: a `Violation` names its `Actor`s, the `Provision`s at issue, and the `Loophole` exploited. When money is part of the story, a `Payment` records who paid whom and through which entities, and the `Violation` lists it under `payments`. A payment's `basis` says how we know: `official_disclosure`, `court_record`, `reported`, or `alleged`. Schemas live in `schema/`.

**No one is listed for doing nothing.** An `Actor` must be referred to by at least one other record; the validator reports `ORPHAN_ACTOR` otherwise. In a violation's `actors`, `role` is `primary` or `enabling` for those who acted and `target` for officials acted against. A decision may list `parties`: officials and offices named in the case.

## The rules

The validator enforces these. Each has a test in `test/validate.test.ts`.

1. **No source, no record.** A `Violation`, `Decision`, or `Payment` needs at least one `Source`. A `Payment` with an amount needs a currency; one without must say `amount_undisclosed: true`.
2. **Three verification states.**
   - `draft`: someone wrote it down. Nothing is confirmed.
   - `cited`: a machine fetched the primary source and found the quoted text there.
   - `verified`: a named human reviewed it. Needs `reviewer` and `reviewed_on`.
3. **Automation never writes `verified`.** `cite-check` can promote `draft` to `cited` and stops there.
4. **A cited `Source` carries proof.** Retrieval date and SHA-256 of the fetched bytes. A verified one also needs an archive URL.
5. **A cited `Provision` carries its excerpt** and the source it was found in.
6. **References must resolve**, and to the right kind of record.
7. **Bluebook parts must render to the stated citation.** `bluebook: { article: 1, section: 9, clause: 8 }` has to produce exactly `U.S. Const. art. I, § 9, cl. 8`. The two cannot drift apart.
8. **Ids are unique and match the filename.**
9. **A `Violation` says what any authority has found.** `legal_status` is `alleged`, `contested`, `found_by_official_body`, or `found_by_court`. A finding needs a `finding_source`. This is separate from `verification` (has a human checked the record?) and `status` (is the conduct ongoing?). A record named Violation is not a claim that a violation was found.

### What `cited` does and does not prove

`cite-check` proves the excerpt appears on the page at the source URL. It does not prove the clause or section number is right, that a case is still good law, or that the provision applies to the violation. Those are the reviewer's job. This is stage one of the three-stage verification in the SCOTUS PRD.

Retrieval dates are UTC.

## Adding a record

1. Copy the closest file in `records/` or `test/fixtures/valid/`.
2. Give it a new id with the right prefix and name the file `<id>.yaml`.
3. Create a `Source` for each URL you rely on. Link them from the record.
4. Set `verification: { status: draft }`.
5. Run `bun src/cli.ts validate records`.

For a `Provision`, add a `text_excerpt` copied from the primary source and a `primary_source`, then run `bun src/cite-check.ts records --write`. If the excerpt is on the page, the record becomes `cited`. If not, it stays `draft` and the table says why.

## What is seeded

The first seed came from the two original planning documents (not published).

- 8 categories and 20 loopholes from PRD-VINDEX. All `draft`.
- 19 provisions, all `cited` against the National Archives transcript of the Constitution or Cornell's Legal Information Institute.
- Actors are only those another record names; counts are in `docs/INDEX.md`.
- 2 violations, both `draft`. Read their `notes` before relying on either.

Nothing is `verified`. No Supreme Court orders are seeded, because none have been checked against the docket.

## Not built yet

Scrapers, monitoring, a site, an API, mirrors, and stages two and three of citation verification (treatment checks and human review queue).

## Ghost records

`actor_type: unidentified` marks an agent who acted in a recorded incident but has not been named by an official source. It requires `agency`, `incident_date` and at least one source. When an official source names the agent, set `identified_as` (the person's Actor id) and `identified_by` (the Source that named them). Identification never comes from photos, video, facial recognition, or tips.

## Reading it without the command line

`bun run build` (from `tracker/`) regenerates three files in `docs/` from the records:

- `vindex.html`: one self-contained page; double-click to open, works offline, searchable.
- `INDEX.md`: every record, grouped by type.
- `vindex.db`: the same data as a SQLite database (git-ignored; rebuild it). Tables `records` and `links`.

Definitions of every term are in `docs/GUIDE.md`. The records stay the master copy; never edit the generated files.
