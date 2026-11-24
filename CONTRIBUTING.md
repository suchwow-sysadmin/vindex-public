# Contributing to VINDEX

Thank you. VINDEX only works if every record can be checked, so these rules are strict.

## Before anything else

1. **No source, no record.** Fetch the document, hash it (`shasum -a 256 <file>`), and record the URL, the retrieval date and the hash in a `Source` record. A document you didn't fetch gets no record.
2. **Official sources carry the facts.** Statutes, court filings and opinions, GAO and inspector-general reports, the Federal Register, agency statements, congressional records, SEC filings. Press can support a record but is never the only basis for a fact.
3. **Quote exactly.** Every quoted sentence must appear word for word in its source, including its punctuation.
4. **Label honestly.** `found_by_court` or `found_by_official_body` only for an actual standing finding, with `finding_source`. Everything else is `alleged` or `contested`, and the official's own stated defense goes in `defense_claimed`.
5. **Never set `verification: verified`.** Only a named reviewer with legal training can.

## People

6. **No one is listed for doing nothing.** A person or institution appears only when a record names them: who acted (`primary`, `enabling`), who was acted against (`target`), or a party to a case. The validator rejects anyone nothing points to.
7. **No one is identified beyond what an official record names.** An unidentified officer stays an `unidentified` ("ghost") record until a charging document, court filing or official investigation names them. Never identify anyone from photos, video, facial recognition, social media, tips, or press reports. A wrong identification can put a person in danger; this rule has no exceptions.
8. **Victims and private people are not tracked.** No records for them, and no personal details beyond what a record strictly needs.

## Other people's work

9. **Don't copy copyrighted material into the repo.** For news articles, record only the URL, retrieval date and hash, plus at most a short quotation where an official's words are reported. Never paste article text, and never commit copies of news articles. Government documents are public domain and may be kept.
10. **VINDEX claims no copyright in what it quotes.** The license covers VINDEX's own work only.

## Before you open a pull request

```bash
cd tracker
bun install
bun run check
```

`bun run check` must pass. A human maintainer reviews and merges every change.
