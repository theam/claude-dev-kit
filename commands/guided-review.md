---
description: Prepare yourself to review a pull request with a guided walkthrough; never approves, posts, or submits a review verdict. Usage - /guided-review <PR number | URL> [--json]
---

Guide the human review of the pull request in the arguments: $ARGUMENTS

Follow the `guided-review` skill. It holds the playbook.

With no PR in the arguments, use the current branch's PR; if there is none, offer a guide for the working-tree diff.

## Run it in this conversation

It's interactive — the reviewer keeps asking follow-ups after the guide. Don't hand it to a subagent.
