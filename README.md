# VINDEX

A public record of constitutional violations by federal officials. Each record traces one act from the person who did it to the law it is said to break. It also names the loophole that let it happen and a fix that would close it.

Every claim rests on an official source: a statute, a court ruling, a GAO decision, an agency filing, a sworn declaration. Each source was retrieved and hashed: its exact bytes were run through SHA-256, so anyone can check a copy against what we cited. Allegations stay labeled as allegations until a court or official body rules.

- **What it is and where it's going:** [docs/VINDEX-PLAN.md](docs/VINDEX-PLAN.md)
- **Every term defined:** [docs/GUIDE.md](docs/GUIDE.md)
- **Every record, with current counts:** [docs/INDEX.md](docs/INDEX.md)

> **How current is this?** The records are current as of late November 2026. The repository is in archive mode to keep out trolling and malicious pull requests, so the maintainer updates it every few months rather than continuously.

## Just to read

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

## Want it as a spreadsheet?

Download **[vindex.xlsx](docs/vindex.xlsx)**. It opens in Excel, Google Sheets, or Numbers. Nothing to install.

- Start with the **"Start here"** tab. It shows you how everything works in four steps.
- Click the little arrow on any column header to filter or sort. For example, show only violations a court has found.
- Click **"Open record"** on any row to read the full record and its sources on the VINDEX website.

The colors tell you how solid each claim is: green means a court or official body found it, yellow means contested or cited, and orange means it's still an allegation.

**Don't edit the spreadsheet or the database directly. Use "Save As" to make your own copy first.** Both files are rebuilt from the records, and the next build replaces them, edits included.

### Can't or won't download a spreadsheet?

That's reasonable, and you have options.

- **The spreadsheet is safe to open.** It's a plain `.xlsx` file, a format that can't contain macros or code. It holds text, links and colors, nothing else.
- **You don't have to download anything.** The [records page](https://suchwow-sysadmin.github.io/vindex-public/vindex.html) shows every record in your browser, with search and filters.

**For the data-driven:** the same records also come as a database file, `docs/vindex.db`. It holds every record, including all the sources and the full text, plus how each record links to the others. Excel for Windows can load it through **Data → Get Data → From Other Sources → From ODBC**, using the free SQLite ODBC driver.

## How it's organized

```
docs/                  what readers use
  vindex.html          the browser page (generated)
  vindex.db            the database (generated)
  vindex.xlsx          the spreadsheet (generated)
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
