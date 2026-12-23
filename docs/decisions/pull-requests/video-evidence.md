---
title: "Story PRs carry an optional MP4 video, asked at the plan gate, handed off by hand on GitHub, uploaded from a public repo only with a go-ahead, and after-only for a new flow"
topic: pull-requests
status: accepted
date: 2026-12-23
stories: ["#110"]
supersedes: null
superseded_by: null
related: []
---

## Context

A reviewer or product owner reading a kit PR has to boot the app to see what changed. The kit's earlier `demo-recording` (0.3.0, removed in 0.5.0) re-ran the e2e flow, made a GIF, and ended as a manual drag-and-drop: it assumed one stack, ran on every user-facing story, and had no upload that worked. #110 brings the video back as `video-evidence`: optional, offered only when detection says it applies, and never a gate.

## Decision

1. **The question is asked at the plan gate**, together with plan approval, never in a separate pause. "Always" and "never" are saved as `evidence.video` in `.claude/dev-kit.json`, a team setting. `--auto-approve` uses the stored value, and `ask` records nothing.
2. **Clips are MP4 through ffmpeg, never GIF.** Without ffmpeg the gate offers the install command or a consented, pinned portable download, and the raw WebM is the last resort, named in the PR.
3. **GitHub gets a prepared hand-off**: the files revealed, a paste-ready comment, and the exact drag instruction. GitLab gets an automatic upload; other hosts get the prepared hand-off. The PR never claims an attachment before it exists.
4. **A public repo needs an explicit go-ahead at the plan gate** before any clip is uploaded. Without it, the clip stays pending attachment for a human check.
5. **A flow the story adds gets an after-only demo.** A flow is changed when an existing spec or route covers it before the story (before/after), and new when none does (a demo, under a **Demo** heading, `Video: attached (demo)`). A story can have both.

## Reason and alternatives

- **Plan gate:** under `/work-story` the `coding-agent` runs as a subagent and can't ask mid-run; the plan gate is the only pause that already exists, and deciding there lets the "before" be recorded on the untouched tree. Rejected: a separate pause before `create-pr`, which needs a third phase in `/work-story`.
- **MP4:** it plays more reliably on GitHub than WebM, keeps its colors, and can be paused and seeked. Rejected: GIF, which is heavier and looked too fast and choppy in 0.3.0.
- **Prepared hand-off on GitHub:** GitHub's API cannot attach a video that plays inline; only a browser drag-and-drop creates `user-attachments` links, including on private repos. Rejected: committing the clips to the PR branch (they reach the default branch and stay in history), an orphan `evidence` branch embedded by URL (only images embed that way), release assets (they clutter Releases and don't play inline), and Actions artifacts (the kit ships no CI runner, and they expire).
- **Public-repo go-ahead:** an attached video in a public repo is world-readable, and the key-frame check can miss something. Asking at the plan gate keeps the step free of a later pause.
- **Demo for a new flow:** a new flow has no "before" to record: no spec covers it on the base branch, so a base-branch worktree or a failing run would show nothing. Rejected: always before/after, which leaves a typical feature story with no video.

## Consequences

- The plan carries an Evidence line, and every story PR carries a `Video:` line with the reason when there is none; neither is cut at `brief`.
- An always/never answer reaches the PR as its own `chore:` commit.
- On GitHub the `Video:` line stays "pending attachment" until someone drags the files in and the link is seen.
- Real-repo verification (Playwright with before/after and a demo, Cypress, the GitHub and GitLab hand-offs) is pending, so #110 stays open after the PR merges.

## History

- 2026-12-23 — #110: added.
