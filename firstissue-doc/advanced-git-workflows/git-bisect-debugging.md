---
title: "Debugging with Git Bisect"
description: "Find the commit that introduced a bug by letting `git bisect` binary search your project history."
readTime: "7 min read"
updated: "2026-12-14"
difficulty: "Intermediate"
order: 5
---

## Overview

Something worked last week and is broken today, and there are dozens of commits in between. Instead of reading every one, you can use `git bisect`. You tell Git one commit where the bug exists and one where it does not. Git checks out a commit halfway between them and asks you to test it. Each answer cuts the remaining range roughly in half, so 1,000 commits take about 10 tests.

## Before You Start

You need two things:

- A bad commit, where the bug happens. This is usually your latest commit.
- A good commit, where the bug did not happen. An old release tag or a commit from before anyone noticed the problem works well.

You also need a reliable way to tell whether the bug is present, such as a command, a test, or a few clicks in the app.

> [!TIP] Start With a Clean Working Tree
> Commit or stash your changes first with `git stash push -u`. Bisect checks out older commits, and uncommitted work can block the checkout or confuse your test results. Run `git stash pop` when you are done.

## Build a Practice Repository

Try bisect on a small repository where one commit breaks an addition script. Run these commands in Git Bash, WSL, or a macOS or Linux terminal:

```bash
git init bisect-demo
cd bisect-demo

# Create 8 commits. From the 6th one on, the script subtracts instead of adding.
for i in 1 2 3 4 5 6 7 8; do
  if [ "$i" -lt 6 ]; then op='+'; else op='-'; fi
  echo "echo \$(( \$1 $op \$2 ))" > add.sh
  echo "change $i" >> notes.txt
  git add add.sh notes.txt
  git commit -m "change $i"
done

# Should print 5, but prints -1
sh add.sh 2 3
```

## Search by Hand

Start a session, then mark the current commit as bad and the first commit as good. `HEAD~7` means seven commits before the current one.

```bash
git bisect start
git bisect bad
git bisect good HEAD~7
```

Git checks out a commit in the middle and shows how much is left:

```text
Bisecting: 3 revisions left to test after this (roughly 2 steps)
[b0adbd3...] change 4
```

Your commit hashes will differ from the ones shown here. Now test this commit:

```bash
sh add.sh 2 3
```

It prints `5`, so the bug is not here yet:

```bash
git bisect good
```

Git moves to `change 6`. Run the same test. This time it prints `-1`:

```bash
git bisect bad
```

Git moves to `change 5`, which prints `5`:

```bash
git bisect good
```

Only one commit can be responsible now, and Git names it:

```text
ffa0bda... is the first 'bad' commit
    change 6
```

Older Git versions print "first bad commit" without the quotes.

## Read the Result and Reset

Look at what the commit changed while you still have its hash:

```bash
git show <commit-hash>
```

Then end the session. This returns you to the branch you started on:

```bash
git bisect reset
```

> [!WARNING] Always Reset
> During a bisect you are in a detached HEAD state on an old commit. Run `git bisect reset` before you write any new code, even if you give up partway through.

## Let Git Run the Test for You

If a command can detect the bug, `git bisect run` does the whole search. The command's exit code is the answer:

- `0` means the commit is good.
- `125` means the commit cannot be tested, so skip it.
- Any other code from `1` to `127` means the commit is bad.

```bash
# Arguments to start: the bad commit first, then the good one
git bisect start HEAD HEAD~7

# Succeeds only when the script prints 5
git bisect run sh -c 'test "$(sh add.sh 2 3)" = 5'

git bisect reset
```

In a real project, the command is often your test runner, for example `git bisect run npm test`.

> [!INFO] Keep Your Test Script Outside the History
> Bisect changes the files in your working tree at every step. If you write a new script to reproduce the bug, leave it untracked or save it outside the repository, so it is still there when Git checks out an older commit.

## Common Pitfalls

- A commit does not build or cannot be tested. Run `git bisect skip` and Git picks another one nearby.
- You marked a commit the wrong way. Save your session with `git bisect log > bisect.log`, delete the wrong line from the file, then run `git bisect reset` followed by `git bisect replay bisect.log`.
- The "good" commit already has the bug. The result will be meaningless, so test it before you trust it.
- The test fails only sometimes. Run it several times before marking a commit, because one wrong answer sends the search to the wrong half.

## Quick Reference

```bash
git bisect start          # begin a session
git bisect bad            # current commit has the bug
git bisect good <commit>  # this commit does not
git bisect skip           # cannot test this commit
git bisect run <command>  # automate the search
git bisect log            # show your answers so far
git bisect reset          # finish and return to your branch
```
