# Knowledge Sanitizing — Always-On Rules

Decisions are written next to tickets, stack traces, and chat, so they pick up data that must never be committed or shared. Sanitize **every** knowledge-base write, whatever the destination (Markdown in the repo or a connector): a new entry, an edit to an existing one, a supersede note, and the index. These rules are the only copy; every adapter applies them.

## Remove

- **Secrets and credentials**: tokens, API keys, passwords, connection strings, signed URLs — including ones pasted inside logs, stack traces, or config snippets.
- **Personal data**: names, emails, phone numbers, user ids, usernames or handles.
- **Customer and company data**: client names, internal project or product code names, private URLs, hostnames, IPs, account or tenant ids, contract, pricing, or commercial details.
- **Production data samples**: real records, payloads, or exports, even partial ones.

## Generalize, don't drop

Keep the decision and its reason; drop only the identifying detail. "The payment provider's webhook retries for 24 hours", not the client's endpoint. "A large customer's import exceeded the limit", not the customer.

## When in doubt, leave it out

If a detail might identify a person, a customer, or a system, remove it. Say in the PR that the entry was trimmed (not what was removed).

## Public repos raise the bar

Check the repo's visibility first (e.g. `gh repo view --json visibility`). In a public repo a Markdown entry is world-readable as soon as the branch is pushed, before any review — sanitize as if publishing.

## Review

The PR lists every entry it adds, updates, or supersedes, so a human reviews them before merge. The security pass checks knowledge-base entries against this file: a leak of anything under **Remove** is a blocking finding.
