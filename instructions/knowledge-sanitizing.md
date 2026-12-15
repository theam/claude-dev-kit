# Knowledge Sanitizing — Always-On Rules

Decisions are written next to tickets, stack traces, and chat, so they pick up data that must never be committed or shared. Sanitize **every** knowledge-base write, whatever the destination (Markdown in the repo or a connector): a new entry, an edit to an existing one, a supersede note, the index, any decision text placed in a PR description or tracker comment, and every learned-feedback bullet. These rules are the only copy; every adapter applies them.

## Remove

- **Secrets and credentials**: tokens, API keys, passwords, connection strings, signed URLs — including ones pasted inside logs, stack traces, or config snippets.
- **Personal data**: names, emails, phone numbers, user ids, usernames or handles.
- **Customer and company data**: client names, internal project or product code names, private URLs, hostnames, IPs, account or tenant ids, contract, pricing, or commercial details.
- **Production data samples**: real records, payloads, or exports, even partial ones.

## Generalize, don't drop

Keep the decision and its reason; drop only the identifying detail. "The payment provider's webhook retries for 24 hours", not the client's endpoint. "A large customer's import exceeded the limit", not the customer.

## References

- Keep a story reference as a bare issue number or key, never a URL into a private tracker or wiki.
- In a public repo, keep a reference only when it points somewhere public (e.g. issues of the same repo); otherwise drop it and mark the entry trimmed. List connector entries in the PR by title, not by private link.

## When in doubt, leave it out

If a detail might identify a person, a customer, or a system, remove it. Say in the PR that the entry was trimmed — see **Trimmed note**.

## Trimmed note

- While sanitizing, note the **kind** of each detail you removed or generalized, from this closed set only: a client name, a person's name, a contact email, an internal URL, a hostname or IP, an account id, a credential, a production sample, a private reference — and "a private detail" for anything else. No qualifiers (vendor, industry, region, environment) and no counts: "a client name" whether one or five were removed.
- The PR's "Decisions recorded" list and the run report mark that entry: `trimmed: <kinds> removed or generalized` — e.g. "trimmed: a client name, an internal URL, a contact email and a credential were removed or generalized".
- **Name kinds only, never the values**, nor anything that lets someone recover them: no partial values, lengths, domains, or hashes. The removed values are written nowhere else either — not in commit messages, reviewer replies, tracker comments, notes, agent output, or run reports.
- When a credential was trimmed, say in the run report (not the PR) that the person should rotate it and clean the source it came from.
- If nothing was trimmed, add no note.
- This applies to every adapter (Markdown, Confluence, generic MCP), to inline decision lists, and to `fix-pr` updates of the PR list.

## Public repos raise the bar

Check the repo's visibility first (e.g. `gh repo view --json visibility`); if it can't be determined, treat the repo as public. In a public repo a Markdown entry is world-readable as soon as the branch is pushed, before any review — sanitize as if publishing. A connector location (a space, page, or shared document) is visible to everyone who can open it; if its sharing can't be determined, sanitize as public.

## Review

The PR lists every entry it adds, updates, or supersedes, so a human reviews them before merge. The security pass checks knowledge-base entries against this file: a leak of anything under **Remove** is a blocking finding.

## After a leak

Editing the entry is not enough: the detail stays in git history and in page version history. Rotate any leaked secret, and with the person's approval purge the page version or rewrite the history.
