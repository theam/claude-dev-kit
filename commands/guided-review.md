---
description: Prepare yourself to review a pull request — reading order with pr-review's findings pinned to each stop, what to skim, how it works, how to check it, questions for the author, and the agent's verdict last as its opinion. Never approves, posts, or submits a review verdict. Usage - /fullstack-dev-kit:guided-review <PR number | URL>
---

Guide the human review of the pull request in the arguments: $ARGUMENTS

Follow the `guided-review` skill. It holds the playbook.

With no PR in the arguments, use the current branch's PR; if there is none, offer a guide for the working-tree diff.

## Run it in this conversation

The guide is interactive — the reviewer keeps asking follow-ups after it — so build it and answer them in the main conversation. Don't hand it to a subagent. The skill's own `pr-review` pass is the exception: it may run in the `pr-reviewer` subagent.
