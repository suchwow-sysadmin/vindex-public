# VINDEX

A public record of constitutional violations by federal officials. Each record traces one act from the person who did it to the law it is said to break. It also names the loophole that let it happen and a fix that would close it.

Every claim rests on an official source: a statute, a court ruling, a GAO decision, an agency filing, a sworn declaration. Each source was retrieved and hashed: its exact bytes were run through SHA-256, so anyone can check a copy against what we cited. Allegations stay labeled as allegations until a court or official body rules.

- **What it is and where it's going:** [docs/VINDEX-PLAN.md](docs/VINDEX-PLAN.md)
- **Every term defined:** [docs/GUIDE.md](docs/GUIDE.md)
- **Every record, with current counts:** [docs/INDEX.md](docs/INDEX.md)

## If you just want to read it

Open **`docs/vindex.html`** in any web browser. It's one file. It works offline and needs no install or account.

- Type in the search box to find a name, a law, a date, a dollar amount, anything.
- Use the two menus to show one kind of record (violations, court decisions, payments) or one verification status.
- Click any record to read it. Click any ID inside it (like `PROV-const-art1-s9-c8`) to jump to that record. The "referenced by" list at the bottom shows everything that points back.

Every record carries three labels. Read them before you read the claim:

| Label | Question it answers | Values |
|---|---|---|
| **verification** | Has anyone checked this record? | draft · cited · verified (only a named human can set *verified*) |
| **legal status** | Who says it was a violation? | alleged · contested · found by official body · found by court |
| **status** | Is it still going on? | ongoing · resolved · contested · ignored |

A record that says *found by court* or *found by official body* names the ruling or finding it rests on. Anything else is a claim, and it's shown next to the official's own defense.

## If you want to ask it questions

`docs/vindex.db` is the same data as a single SQLite file. You don't need a server.

1. Install the free [DB Browser for SQLite](https://sqlitebrowser.org).
2. Open `docs/vindex.db`.
3. Look at two tables. `records` has one row per record (id, kind, title, status, legal status, date). `links` has one row per reference between records.

Examples you can paste into the "Execute SQL" tab:

```sql
-- Every violation an official body or court has found
select id, title, legal_status from records
where kind = 'Violation' and legal_status like 'found%';

-- Everything that cites the Foreign Emoluments Clause
select r.id, r.title from links l join records r on r.id = l.from_id
where l.to_id = 'PROV-const-art1-s9-c8';

-- Every record that names a given official
select r.kind, r.id, r.title from links l join records r on r.id = l.from_id
where l.to_id = 'ACT-pete-hegseth';
```

The database is rebuilt from the records, so don't edit it. Edits there are lost on the next build.

## How it's organized

```
docs/                  what readers use
  vindex.html          the browser page (generated)
  vindex.db            the database (generated, not in git)
  INDEX.md             every record by type (generated)
  GUIDE.md             definitions and rules
  VINDEX-PLAN.md       one-page overview and roadmap
tracker/               the record itself
  records/             one plain-text file per record, the master copy
    violations/  decisions/  actors/  provisions/  sources/
    loopholes/  remediations/  payments/  categories/  precedent-violations/
  schema/              the rules every record must follow
  src/                 validator, citation checker, page and database builder, Congress import
  test/                tests for all of the above
  README.md            technical reference for the data model
```

The text files in `tracker/records/` are the master copy. Everything in `docs/` that says *generated* is rebuilt from them.

## If you want to add or fix a record

You need [bun](https://bun.sh). Then:

```bash
cd tracker
bun install            # once
```

1. **Find or fetch the source first.** No source, no record. Save the document and record its hash (`shasum -a 256 <file>`) in a `Source` record, with the URL and the date you retrieved it.
2. **Copy a similar record** from `tracker/records/` and edit it. The file name must be the record's `id` plus `.yaml`.
3. **Run the gate:**

   ```bash
   bun run check
   ```

   This runs the tests, checks every record against the rules, checks every quoted law against its official text, and rebuilds `docs/`. It must end without errors before anything is committed.

Other commands, all run from `tracker/`:

| Command | What it does |
|---|---|
| `bun run check` | Tests, validate, cite-check and build, in one gate |
| `bun run validate` | Check every record against the rules |
| `bun run cite-check` | Fetch each cited law and confirm the quoted passage is in it |
| `bun run build` | Rebuild `docs/vindex.html`, `docs/INDEX.md` and `docs/vindex.db` |
| `bun run stats` | Count records by type and verification status |
| `bun run import-congress` | Fill in official details (office, state, district, party) for members of Congress that a record already names. `--all` writes every member, but `check` then rejects the ones nothing points to |

To refresh Congress when the 120th Congress is seated (January 3, 2027):

```bash
bun src/import-congress.ts --raw <empty-folder> --fetch --retrieved-on YYYY-MM-DD
```

### The rules a record must follow

1. **No source, no record.** Violations, decisions and payments need at least one fetched, hashed source.
2. **Software never marks anything verified.** Only a named reviewer can.
3. **Quote exactly.** Every quoted sentence must appear word for word in the cited source.
4. **Findings need their finding.** *Found by court* or *found by official body* must name the ruling or finding. If a higher court reversed it, the label changes and the notes tell the history.
5. **The other side goes in the record.** Every violation records the official's stated defense, in their own words.
6. **No one is listed for doing nothing.** A person or institution gets a record only when another record names them: who acted (*primary*, *enabling*), who was acted against (*target*), or a party to a case. `bun run check` rejects anyone nothing points to.
7. **Victims and private people aren't tracked.** No records for them, no personal details.
8. **Ghosts are named only by official sources.** An unidentified agent stays a "ghost" record until a charging document, court filing or official investigation names them. Never from photos, video, facial recognition or tips.
9. **"Unqualified" needs its basis** stated right next to it: the statutory requirement, or the official record set against the job's duties.

Details on every field are in [tracker/README.md](tracker/README.md). Contributors: read [CONTRIBUTING.md](CONTRIBUTING.md) first.

## License

Everything here, code and records alike, is under the MIT License (see `LICENSE`). Keep the copyright notice when you copy it, which keeps the credit back to VINDEX. VINDEX claims no copyright in what it quotes: quoted material belongs to its owners, and the government documents the records quote are public domain.

## Disclaimer

VINDEX organizes public records. It is not legal advice, and a record marked *draft* or *cited* has not been reviewed by a person with legal training.
