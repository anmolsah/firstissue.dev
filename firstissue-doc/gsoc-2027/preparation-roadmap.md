---
title: "GSoC 2027 Month-by-Month Preparation Roadmap"
description: "A week-by-week plan from December 2026 to the March 30, 2027 deadline, built around the official timeline."
readTime: "10 min read"
updated: "2026-12-14"
difficulty: "Beginner"
order: 2
---

## Why Start Now

The organizations for 2027 are announced on February 18, and proposals close on March 30. That leaves six weeks between seeing the official list and the deadline. That is not enough time to learn a new codebase, get pull requests merged and earn a mentor's trust from zero. The contributors who get selected almost always started months earlier with organizations that were very likely to return.

This roadmap assumes you start in mid-December 2026. If you start later, compress phases 1 and 2, but do not skip them.

> [!TIP] The one rule that matters most
> Pick an organization early and become a familiar name in its community. Mentors choose people they already know. Everything below serves that goal.

## Phase 0: Fundamentals (December 2026)

Goal: be able to work in any open-source repository without getting stuck on tooling.

- Git: clone, branch, commit, rebase, resolve merge conflicts, and keep a fork in sync with upstream. The Git Commands and Advanced Git sections of these docs cover all of it.
- GitHub or GitLab flow: forks, pull requests, review comments, CI checks. Some orgs (for example GitLab, KDE, GNOME and Debian) use GitLab or their own infrastructure, so know both.
- One language well. Python, JavaScript/TypeScript, C++, C and Java cover most GSoC orgs. Depth in one beats surface knowledge of five.
- Reading code: practice finding where a feature lives in a large repository using search, tests and git blame.
- Build a small public project so mentors can see how you write code.

Checkpoint: you can fork a repository, build it locally, run its tests and open a pull request without help.

## Phase 1: Shortlist Organizations (Late December to Early January)

Goal: choose two or three organizations to focus on.

1. Open the FirstIssue.dev GSoC org list and filter to the "Very likely" and "Likely" tiers.
2. Filter by the language and domain you already know.
3. For each candidate, open its 2026 ideas page (linked on the list) and read every idea. Ideas often carry over to the next year.
4. Check the community: is the chat active, do maintainers answer questions within a few days, are recent pull requests reviewed?
5. Narrow to two or three organizations. One is ideal; three is the maximum you can contribute to properly.

The guide "Choosing the Right GSoC Organization" explains the selection signals in detail.

Checkpoint: a written shortlist with each org's repository, chat link and two or three ideas you find interesting.

## Phase 2: First Contributions (January to Mid-February)

Goal: land your first merged pull requests and become known in the community.

- Week 1: Join the org's chat (Zulip, Slack, Discord, Matrix, IRC or a mailing list). Read the contributor guide and code of conduct. Introduce yourself in one short message: your background, what you want to work on and a link to your GitHub profile.
- Week 1: Set up the development environment and build the project. If the setup docs are wrong, fixing them is a good first contribution.
- Weeks 2 to 4: Pick an issue labeled "good first issue", "beginner" or "help wanted". Comment that you are working on it, then open a focused pull request.
- Weeks 4 to 7: Move to slightly larger issues, ideally in the part of the codebase related to the idea you want. Review other people's pull requests and help newcomers in chat.

> [!WARNING] Quality over quantity
> Ten typo pull requests do not impress mentors. Two well-tested pull requests that fix real bugs do. Large numbers of low-effort pull requests during GSoC season annoy maintainers and can hurt your chances.

Checkpoint: by February 18 you have at least one merged or under-review pull request and maintainers recognize your name.

## Phase 3: Organizations Announced (February 18)

Goal: confirm your choice and lock in a project idea.

1. On February 18, check the official list at summerofcode.withgoogle.com. The FirstIssue.dev org list is then updated to mark which orgs are confirmed.
2. If your org is on the list, open its 2027 ideas page. Pick one idea, or two at most.
3. If your org is not on the list, move to your second choice right away. Many orgs also run their own mentorship programs or come back the following year, so your contributions are not wasted.

## Phase 4: Discuss Your Idea With Mentors (February 18 to March 14)

Goal: shape your proposal together with the mentor before you write it.

- Post in the org's chosen channel (not in private messages unless the org asks for that) explaining your understanding of the idea and your initial approach.
- Ask specific questions that show you read the code: "The parser in module X does Y; should the new feature extend it or replace it?"
- Keep contributing code in the same area as your idea. A small proof-of-concept pull request is strong evidence.
- Ask whether the mentor is willing to review a proposal draft, and when.

## Phase 5: Write and Submit (March 1 to March 30)

Goal: submit a strong proposal well before the deadline.

- March 1 to 10: Write the first draft using your org's proposal template if it has one. The "Writing a Winning GSoC Proposal" guide covers the structure.
- March 10 to 20: Share the draft with the mentor (once the window opens on March 15, you can also upload a draft on the GSoC site if your org asks for that). Revise based on feedback.
- March 20 to 28: Final proofread. Check every link, the timeline and your availability section.
- By March 28: Submit the final PDF on summerofcode.withgoogle.com. Do not wait for March 30; the deadline is 18:00 UTC and late submissions are never accepted.

## Phase 6: While You Wait (March 30 to April 29)

Keep contributing. Organizations rank proposals until April 20, and many mentors watch which applicants stay active after submitting. Results are announced on April 29.

If you are accepted, the community bonding period (April 29 to May 23) is when you set up communication with your mentor, finalize milestones and read the code you will touch. Coding starts on May 24.

## Quick Checklist

- Fundamentals ready: Git, one language, local builds and tests.
- Two or three organizations shortlisted from the Very likely and Likely tiers.
- Joined each org's chat and introduced yourself.
- At least one merged or reviewed pull request by February 18.
- Idea discussed publicly with mentors before March 15.
- Proposal draft reviewed by a mentor.
- Final proposal submitted by March 28.
