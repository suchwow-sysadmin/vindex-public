---
title: VINDEX
permalink: /
---

# VINDEX

A public record of constitutional violations by federal officials. Each record traces one act from the person who did it to the law it is said to break. It also names the loophole that let it happen and a fix that would close it.

<div class="cards">
  <a class="card" href="vindex.html"><b>Browse the records</b><span>Search any name, law, date or dollar amount. Click a record to read it and follow its links.</span></a>
  <a class="card" href="https://lite.datasette.io/?url=https://suchwow-sysadmin.github.io/vindex-public/vindex.db#/vindex/records"><b>Filter the data</b><span>A spreadsheet view in your browser. Click any value to filter by it, or download what you find.</span></a>
  <a class="card" href="GUIDE.html"><b>Learn the terms</b><span>What every label and record type means.</span></a>
</div>

## How to read a record

Every record carries three labels. Read them before you read the claim.

| Label | Question it answers | Values |
|---|---|---|
| **verification** | Has anyone checked this record? | draft · cited · verified (only a named person can set *verified*) |
| **legal status** | Who says it was a violation? | alleged · contested · found by official body · found by court |
| **status** | Is it still going on? | ongoing · resolved · contested · ignored |

A record that says *found by court* or *found by official body* names the ruling or finding it rests on. Anything else is a claim, and it's shown next to the official's own defense.

## Why you can trust it

- **No source, no record.** Every claim rests on an official source: a statute, a court ruling, a GAO decision, an agency filing, a sworn declaration. Each source was saved and fingerprinted (SHA-256), so anyone can check their copy against what was cited.
- **People verify, software doesn't.** Software checks that every quoted law matches its official text. Only a named reviewer can mark a record verified.
- **Allegations stay allegations** until a court or official body rules.
- **The other side goes in the record.** Every violation includes the official's stated defense, in their own words.
- **No one is listed for doing nothing.** A person appears only when an official record ties them to an act. Victims and private people are never tracked.

## The Supreme Court's shadow docket

Emergency rulings get the same treatment. A ruling that breaks with precedent is recorded next to the precedent it breaks, with the votes and the dissents.

## Where it's going

1. **Foundation** (done): the data model, the evidence rules, citation checking.
2. **Review and growth:** legal reviewers promote draft records to verified. State law and the military code are added.
3. **Handoff:** an organization that can run it long term takes ownership.

**What would help:** reviewers with legal training, and an institution willing to hold the record once it's built. More in [the plan](VINDEX-PLAN.html).

## For contributors

The records are plain text files, one per record, in [`tracker/records/`](https://github.com/suchwow-sysadmin/vindex-public/tree/main/tracker/records). Everything on this site is rebuilt from them. See [CONTRIBUTING.md](https://github.com/suchwow-sysadmin/vindex-public/blob/main/CONTRIBUTING.md) to add or fix a record.
