# VINDEX guide

VINDEX is a record of constitutional violations by federal officials. Each record traces one act to the person who did it and the law it is said to break. It also names the loophole that allowed the act and a fix that would close that loophole.

This guide defines every term the records use. For the full list of records, see [INDEX.md](INDEX.md).

## How to read it

- **Open `vindex.html`** in any web browser. It's a single file that works offline. Search for a name, law, or date, filter by record type, and click any linked ID to follow it to the record it points to.

- **For spreadsheet-style questions, open `vindex.db`** in the free app [DB Browser for SQLite](https://sqlitebrowser.org). It has two tables. `records` holds one row per record. `links` holds one row per reference between records. For example, to see every record that cites the Foreign Emoluments Clause, look in `links` for rows whose `to_id` is `PROV-const-art1-s9-c8`.

- **The master copy is the text files** in `tracker/records/`, one file per record. The page, the database, and the index are all rebuilt from those files with `bun run build`. Edit a text file, never the database.

## Record types

| Type | ID starts with | What it is |
|---|---|---|
| Violation | `VIO-` | One act by an official, with its date, the people involved, the laws it is said to break, and the sources. |
| Category | `CAT-` | The kind of violation, such as emoluments or impoundment. |
| Person or institution | `ACT-` | An officeholder, or a body such as the executive branch or DOGE. An *unidentified* actor (a "ghost") is an agent who acted in a recorded incident but hasn't been named by any official source. |
| Law | `PROV-` | A constitutional clause, statute, or court case, with a passage quoted from the official text. |
| Loophole | `LOOP-` | The gap in the law that let the act happen. |
| Fix | `REM-` | A proposed change that would close a loophole: an amendment, a law, a regulation, or a court rule. |
| Court decision | `DEC-` | A ruling by any federal court, including Supreme Court emergency ("shadow docket") orders, with the votes and dissents. |
| Break with precedent | `PV-` | A ruling recorded next to the earlier precedent it departs from. |
| Payment | `PAY-` | Money moving from a payer to a payee, through any intermediaries, with the amount where it's known. |
| Source | `SRC-` | A document that records rest on, such as a law, a court filing, or an official page, with the date it was retrieved. |

## The three labels on every violation

Each violation carries three separate labels, because they answer different questions.

**1. Has anyone checked this record?** (`verification`)

- **draft**: written but not yet checked. Treat it as a lead.
- **cited**: software has confirmed the quoted law matches the official text, or that the source was retrieved and hashed.
- **verified**: a named human reviewer has checked it. Software can never set this.

**2. Who says it was a violation?** (`legal_status`)

- **alleged**: someone has claimed it. No official ruling exists.
- **contested**: the claim is formally disputed, for example by the official who acted.
- **found by official body**: an inspector general, the GAO, an ethics office, or a similar body has found a violation. The record must name that finding.
- **found by court**: a court has ruled that it was a violation. The record must name that ruling.

**3. Is it still going on?** (`status`)

- **ongoing**: the conduct continues.
- **resolved**: it has stopped or been reversed.
- **contested**: whether it is still going on is itself disputed.
- **ignored**: a ruling or finding against it was never acted on.

## Other terms

- **Severity**: critical, high, medium, or low. This is the recorder's judgment of how serious the act is, and a reviewer can change it.

- **Primary or enabling actor**: the primary actor did the act. An enabling actor made it possible, for example by carrying out an order.

- **Defense claimed**: the official's own stated justification. It's recorded next to every allegation so readers see both sides.

- **Loophole type**: what kind of rule the gap is in. *Constitutional* means the Constitution's text, *statutory* means a law Congress passed, *procedural* means court or agency procedure, and *norm* means a custom that was never written down.

- **Fix difficulty**: the lightest change that would close the loophole, from hardest to easiest. In order: a constitutional amendment, new legislation, a regulation, or a norm.

- **Payment basis**: how we know about a payment. In order from strongest to weakest: an official disclosure, a court record, a news report, or an allegation.

- **Shadow docket**: Supreme Court orders issued on an emergency basis, usually without full briefing or oral argument, and often without an explanation.

- **Hashed** (`content_sha256`): the source's exact bytes, as retrieved, were run through SHA-256 to produce a 64-character code. Hash any copy of the document the same way: if the codes match, it's the same document byte for byte; if the document was changed later, they won't match.

## Categories

| Category | Focus |
|---|---|
| Court Defiance | Explicit ignoring of injunctions |
| Due Process | Deportations without hearings, asset seizures |
| Emoluments Clause | Foreign payments, business dealings |
| Impoundment | Refusing to spend appropriated funds |
| Recess Appointments | Circumventing Senate confirmation |
| Separation of Powers | Executive usurping legislative or judicial authority |
| Shadow Docket Abuse | Emergency rulings without briefing |
| DOGE / Unelected Authority | Unelected private citizens exercising executive authority over federal agencies |
| Ghost Agents / Unidentified Federal Agents | Federal agents using force or making arrests without identifying themselves or being identified afterward |

## The rules

1. **No source, no record.** Software rejects any violation that doesn't cite one.
2. **Software never marks anything verified.** Only a named person can.
3. **Allegations stay labeled as allegations** until a court or official body rules.
4. **No one is listed for doing nothing.** A person or institution has a record only when a violation, decision, payment or other record names them, as the one who acted, the one acted against (*target*), or a party to a case. Software rejects any person nothing points to.
5. **Victims are never named,** and private people aren't tracked. VINDEX tracks officials.
6. **Ghosts are named only by official sources.** An unidentified agent is linked to a real person only when a charging document, court filing, or official investigation names them, never from photos, video, facial recognition, or tips.
7. **Quoted material belongs to its owners.** VINDEX claims no copyright in what it quotes. News sources are recorded by URL, date and hash only; no article copies are kept.
