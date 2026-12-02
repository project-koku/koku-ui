---
status: accepted
date: 2026-11-30
---

# Skip FR/DE prefix for http(s) URL messages

## Context and Problem Statement

`translations:test` prefixes every FormatJS string with `FR`/`DE` so untranslated UI copy is visible. Documentation and other href messages are also strings in the catalog; prefixing them produces invalid URLs.

Related plan: [`../plans/0011-doc-url-messages.md`](../plans/0011-doc-url-messages.md).

## Considered Options

- Skip prefixing by message id prefix (`doc_`)
- Skip prefixing when the literal value starts with `http://` or `https://`

## Decision Outcome

Chosen option: **content-based skip** (`/^https?:\/\//`), because it also protects non-doc URL messages that remain in `messages.ts` (`redHatStatusUrl`, `kokuAppUrl`) without maintaining a key allowlist.

### Consequences

- Any future URL stored as a message default stays valid under locale test prefixes.
- Non-URL strings continue to receive the `FR`/`DE` prefix.
