---
title: "Choosing the Right GSoC Organization"
description: "How to read the likely-org list, which orgs fit your tech stack, and the signals that separate a good target from a bad one."
readTime: "11 min read"
updated: "2026-12-14"
difficulty: "Beginner"
order: 3
---

## Why the Choice Matters More Than Anything Else

Your organization decides your mentor, your codebase, your competition and the ideas you can apply to. Picking well in December saves you from switching orgs in March with no contributions to show.

The best target is an organization that:

1. Is very likely to take part in GSoC 2027.
2. Uses a language and domain you already know.
3. Has an active, welcoming community that reviews newcomer pull requests.
4. Mentors enough contributors that you are not competing for a single slot.

## How the FirstIssue.dev Likely-Org List Works

The list is built from the official GSoC archive (summerofcode.withgoogle.com) for 2022 to 2026. Every organization that took part in any of those years is ranked into a tier:

- Very likely: took part in 2026 and returned three or more years in a row, or took part in four of the last five years. 135 organizations.
- Likely: took part in 2026 and has a shorter run of years, or took part three or more times but sat out 2026 only. 47 organizations.
- Possible: first took part in 2026, or has a short or patchy record. 51 organizations.
- Long shot: only appeared in 2022 or 2023. 74 organizations.
- Confirmed: on Google's official 2027 list. This tier fills in after February 18, 2027.

Each org also shows its slots: how many contributors it mentored in its most recent GSoC year. More slots means more accepted proposals, though popular orgs also receive far more applications.

> [!INFO] Past participation is a forecast, not a promise
> Google approves organizations again every year. Even long-running orgs sometimes skip a year, and around 20 new orgs join each year. Focus on the Very likely tier, but always confirm on February 18.

## Organizations by Tech Stack

The organizations below are in the Very likely or Likely tier. The number in brackets is how many contributors each mentored in its most recent GSoC year. Use these lists as a starting point, then check each org's ideas page.

### Python

Apache Software Foundation (34), Machine Learning for Science, ML4SCI (30), NumFOCUS (26), OWASP Foundation (26), CERN-HSF (25), INCF (22), FOSSASIA (18), UC OSPO (15), Python Software Foundation (13), Zulip (11), Sugar Labs (10), MetaBrainz Foundation (7), OpenWISP (5), Learning Equality (3).

### JavaScript, TypeScript and Web

Rocket.Chat (10), Wikimedia Foundation (8), Processing Foundation (6), Jitsi (5), Drupal Association (5), Meshery (5), Joplin (5), Jenkins (5), Neutralinojs (3), Open Food Facts (3).

### C and C++ (systems, compilers, media)

The Linux Foundation (18), VideoLAN (15), LLVM Compiler Infrastructure (11), KDE Community (11), The FreeBSD Project (10), Blender Foundation (8), RTEMS Project (8), MariaDB (8), CGAL Project (7), BRL-CAD (7), PostgreSQL (6), GNOME Foundation (6), GNU Compiler Collection (5), CRIU (4), QEMU (4), The NetBSD Foundation (4).

### Java, Kotlin, Scala and Android

Apache Software Foundation (34), Scala Center (14), The Mifos Initiative (13), International Catrobat Association (12), OpenMRS (7), Eclipse Foundation (6), checkstyle (6), Jenkins (5).

### Rust

The Rust Foundation (13), MetaCall (6), CCExtractor Development (6), GNOME Foundation (6), dora-rs (4), Neovim (2). Many C and systems orgs, including the Linux Foundation and QEMU, now also have Rust ideas.

### Go, Cloud and DevOps

Kubeflow (8), CNCF (5), Meshery (5), GitLab (5), Keploy (5), Jenkins (5), The Honeynet Project (8), openSUSE Project (7).

### Machine Learning and AI

ML4SCI (30), CERN-HSF (25), INCF (22), OpenVINO Toolkit (17), HumanAI (13), The Julia Language (12), OpenCV (9), Kornia (2).

### Mobile and Flutter

AOSSIE (21), FOSSASIA (18), International Catrobat Association (12), Zulip (11), Liquid Galaxy project (10), The Palisadoes Foundation (7), Dart (5), API Dash (3).

### Science, Data and Research

NumFOCUS (26), R project for statistical computing (25), CERN-HSF (25), INCF (22), The Julia Language (12), National Resource for Network Biology (7), IOOS (7), OpenAstronomy (4), cBioPortal for Cancer Genomics (5).

### Security

OWASP Foundation (26), The Honeynet Project (8), FOSSology (7), Rizin (4), FLARE (4), The Tor Project (3), Metasploit (3).

> [!TIP] Umbrella organizations
> Some orgs are umbrellas that host many smaller projects, each with its own mentors: Apache Software Foundation, NumFOCUS, Python Software Foundation, CERN-HSF, OSGeo, UC OSPO and The Linux Foundation are examples. When you target an umbrella, you are really targeting one of its sub-projects. Read the umbrella's ideas page to find the sub-project, then join that sub-project's own community.

## Signals to Check Before You Commit

Open the org's repository, chat and 2026 ideas page and check each of these:

1. Ideas page quality. Clear ideas with listed mentors, required skills and a difficulty level mean an organized org.
2. Chat activity. Questions get answered within a few days, and maintainers are friendly to newcomers.
3. Pull request review speed. Look at recently merged pull requests from new contributors. If newcomer pull requests sit unreviewed for months, you will struggle to show progress.
4. Good first issues. The repository has open, unassigned issues labeled for beginners.
5. Contributor guide. A CONTRIBUTING file and setup docs that actually work.
6. GSoC-specific instructions. Many orgs require a qualification task, a specific proposal template or a pull request before you apply. Find these rules early.

## Competition: Big Orgs vs. Smaller Orgs

Organizations with many slots, such as Apache, ML4SCI, NumFOCUS and OWASP, accept the most contributors, but they also attract the most applicants. Smaller orgs with 3 to 6 slots often get far fewer serious applicants per slot, and mentors there have more time for newcomers.

A practical strategy:

- Primary target: one org where you are genuinely interested in the code and can contribute meaningfully.
- Backup target: one smaller or less famous org in the same tech stack.

Avoid choosing an org only because it is famous. A strong record in a 4-slot org beats being one of hundreds of applicants in a big one.

## Picking a Project Idea

- Pick ideas that match your skills, not the most impressive-sounding one.
- Prefer medium-sized (about 175 hours) ideas for your first GSoC unless you have a lot of free time. Large projects (about 350 hours) are a full-time summer commitment.
- Avoid ideas with no listed mentor or an unclear scope.
- If an idea is popular and crowded, consider a related, less crowded idea in the same org, or propose your own idea after discussing it with mentors. Some orgs welcome custom ideas.

## Red Flags

- No activity in the repository for several months.
- Mentors who never answer questions in public channels.
- Ideas pages copied unchanged for several years with no progress.
- An org that asks you to pay for anything. GSoC never charges contributors.
