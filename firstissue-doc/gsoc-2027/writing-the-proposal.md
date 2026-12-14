---
title: "Writing a Winning GSoC Proposal"
description: "Section-by-section proposal structure, realistic timelines, getting mentor feedback, and the mistakes that get proposals rejected."
readTime: "12 min read"
updated: "2026-12-14"
difficulty: "Intermediate"
order: 5
---

## What a Proposal Is For

A GSoC proposal is a project plan written for one mentor. It answers four questions:

1. Do you understand the problem and the existing code?
2. Is your solution technically sound?
3. Can you finish it in the time available?
4. Are you the right person, based on what you have already done in this community?

The official FAQ lists detailed goals, a clear method and a clear timeline as what proposals need, and names prior interaction with the mentor as the most critical factor. A proposal from someone the mentor has never heard of rarely wins, however well written.

> [!INFO] Use your organization's template
> Many orgs publish their own proposal template or required sections. If yours does, follow it exactly. The structure below is a general fallback.

## Recommended Structure

### 1. Title and Basic Information

Project title (match the idea name), your name, email, GitHub profile, chat username, time zone, university or current role, and the project size (small, medium or large).

### 2. Synopsis

Two or three short paragraphs: what the problem is, what you will build, and who benefits. A mentor should understand your whole project after reading this section alone.

### 3. Benefits to the Community

Explain who will use the result and how. Link to issues or discussions that show users asked for it.

### 4. Technical Details

This is the core of the proposal and should be the longest section.

- Describe how the relevant part of the code works today, with references to files or modules. This proves you read it.
- Describe your approach: architecture, data models, APIs, algorithms, libraries.
- Include diagrams, pseudocode or small code snippets where they help.
- Discuss alternatives you considered and why you rejected them.
- Call out risks and open questions, and how you will handle them.
- Explain your testing plan and what documentation you will write.

### 5. Timeline

Break the coding period into weeks with concrete deliverables. Use the official 2027 dates: coding starts on May 24, midterm evaluations run July 5 to 9, and the standard final week is August 16 to 23.

```text
Community bonding (Apr 29 - May 23): finalize design with mentor, set up
  benchmarks, write a design doc for the new indexing API.
Week 1-2 (May 24 - Jun 6): implement tokenizer refactor + unit tests.
Week 3-4 (Jun 7 - Jun 20): incremental index builder, behind a feature flag.
Week 5-6 (Jun 21 - Jul 4): integrate with search endpoint; benchmarks.
Midterm (Jul 5 - Jul 9): working incremental indexing for posts.
Week 7-8 (Jul 10 - Jul 23): extend to comments and attachments.
Week 9-10 (Jul 24 - Aug 6): migration script, docs, edge cases.
Week 11 (Aug 7 - Aug 15): buffer week for review feedback and bugs.
Final week (Aug 16 - Aug 23): final report, cleanup, hand-off notes.
```

Every week should end with something a mentor can review. Include at least one buffer week.

### 6. Prior Contributions

List your pull requests and issues in this organization with links and one line each on what they did. This section often decides close cases.

### 7. About You and Availability

- Relevant experience and skills, briefly.
- Hours per week you will work (for example, 30 hours a week for a large project).
- Exams, travel, internships or other commitments during the coding period, with dates. Being honest here is expected; hiding it is a serious problem later.
- Why this org and this project.

### 8. Post-GSoC Plans

Mentors like contributors who stay. Mention what you would like to keep working on after the summer.

## Getting Feedback From Mentors

1. Discuss your approach in public chat before you write the full draft.
2. Share the draft at least 10 days before the deadline. Use a Google Doc with comment access, or the draft feature on the GSoC site once the window opens on March 15, if your org prefers it.
3. Ask for specific feedback: "Is the scope realistic for 175 hours?" gets a better answer than "Please review my proposal."
4. Act on the feedback and say what you changed.

## Common Reasons Proposals Get Rejected

- No prior contact with the org or no contributions.
- Copying the idea description back to the mentor without adding anything.
- A vague timeline ("Weeks 1-4: implement feature").
- Unrealistic scope for the project size.
- Proposal clearly written by AI. The official FAQ warns this can mean automatic rejection depending on the org.
- Ignoring the org's template or required qualification task.
- Submitting at the last minute with broken links or the wrong file.

## Final Submission Checklist

- The proposal follows the org's template and required sections.
- The project size (small, medium or large) matches the idea.
- The timeline uses the official 2027 dates and includes a buffer week.
- Every link works and points to your own pull requests and issues.
- A mentor has seen a draft.
- Submitted on summerofcode.withgoogle.com before March 30, 2027, 18:00 UTC. Aim for March 28.
