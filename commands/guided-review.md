---
description: Prepare yourself to review a pull request as a walkthrough — the story, the flow, the stops in reading order with pr-review's findings pinned to each, then how to check it, questions for the author, and the agent's verdict last as its opinion. --json also saves the walkthrough as a checked JSON file. Never approves, posts, or submits a review verdict. Usage - /guided-review <PR number | URL> [--json]
---

Guide the human review of the pull request in the arguments: $ARGUMENTS

Follow the `guided-review` skill. It holds the playbook.

With no PR in the arguments, use the current branch's PR; if there is none, offer a guide for the working-tree diff.

## Run it in this conversation

It's interactive — the reviewer keeps asking follow-ups after the guide. Don't hand it to a subagent.
