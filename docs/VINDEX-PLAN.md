# VINDEX

A public record of constitutional violations by federal officials. Each record traces one act from the person who did it to the law it broke. It also names the loophole that let it happen and a fix that would close it.

The Supreme Court's emergency "shadow docket" gets the same treatment. A ruling that breaks with precedent is recorded alongside the precedent it breaks, with the votes and the dissents.

## Why it can be trusted

- **No source, no record.** Every violation must cite at least one source. Software rejects any record that doesn't.

- **People verify, software doesn't.** Software can only check citations against primary text: the Constitution, the U.S. Code, the case reports. Only a named human reviewer can mark a record verified.

- **Allegations are labeled as allegations.** Each record says whether a court or official body has found a violation, or whether it is still alleged or contested. The actor's own defense is recorded next to the claim.

- **No one is listed for doing nothing.** A person appears only when an official record ties them to an act: as the one who acted, the one acted against, or a party to a case.

- **Readable without the software.** Records are plain text files. Anyone can read, copy, or audit them, and an organization could take them over intact.

## What exists now

- A data model covering violations, loopholes, remediations, Supreme Court decisions, officials, laws, sources, and payments (10 record types). Payments trace money from payer to payee through any intermediaries.

- A validator that refuses any record that breaks the rules above, backed by 61 automated tests.

- A citation checker that fetches the primary text of each law and confirms the quote matches. All 19 seeded legal provisions pass.

- Seed records: 8 categories of violation, 20 documented loopholes, 31 sources, all nine sitting Supreme Court justices, the President, Vice President and Cabinet, DOGE and the executive orders behind it, and 2 draft violations awaiting review.

## Roadmap

1. **Foundation** (done). Data model, evidence rules, citation checking.

2. **Review and growth.** Legal reviewers promote draft records to verified. State law and the military code are added as citable provisions. A public read-only site goes up.

3. **Handoff.** An organization that can run it long term takes ownership.

## What would help

Reviewers with legal training, and an institution willing to hold the record once it's built.
