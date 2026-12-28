---
title: "Find Out Why a Line Changed"
description: "Use git blame and git log -S to trace a puzzling setting back to the commit that explains it"
readTime: "7 min read"
updated: "2026-12-26"
difficulty: "Beginner"
order: 31
---

## Overview

You open a settings file and find `timeout: 90`. Why 90? Before you change the value, it helps to know who chose it and for what reason. Git usually has the answer, but the first name it shows you may belong to someone who only moved the line.

This guide uses two commands:

- `git blame` shows, for each line of a file, the last commit that touched it.
- `git log -S` finds the commits that added or removed a piece of text.

A commit is a saved change with an author, a date and a message. The short code in front of it, such as `7fc910d`, is its ID.

## Build a small example

You can follow along in an empty folder. These commands make a repository with three commits, and nothing in it matters, so you can delete it afterwards. On Windows, use Git Bash. If `git commit` asks who you are, set your name and email first, as the setup guide in this section shows.

```bash
mkdir line-history-demo
cd line-history-demo
git init

printf 'retries: 2\ntimeout: 30\n' > settings.yml
git add settings.yml
git commit -m "Add settings file"

printf 'retries: 2\ntimeout: 90\n' > settings.yml
git commit -am "Raise timeout for slow report exports"

printf 'server:\n  retries: 2\n  timeout: 90\n' > settings.yml
git commit -am "Group settings under server"
```

In the output below, three made-up people wrote these commits: maya, omar and lena. On your computer you will see your own name three times, and the IDs and dates will be different.

## Step 1: Ask who touched the line last

`-L 3,3` limits the output to line 3. Without it you get the whole file.

```bash
git blame -L 3,3 settings.yml
```

```text
31074ab6 (lena 2026-06-09 10:00:00 +0000 3)   timeout: 90
```

It looks like lena chose 90. Check the commit before you believe that.

## Step 2: Read the diff

A diff shows what a commit removed (`-`) and what it added (`+`). The output here and below is shortened to the author, the message and the changed lines.

```bash
git show 31074ab6
```

```text
Author: lena

    Group settings under server

@@ -1,2 +1,3 @@
-retries: 2
-timeout: 90
+server:
+  retries: 2
+  timeout: 90
```

The value was already 90 before this commit. lena put the settings under `server:`, which moved the line two spaces to the right. For Git that is a changed line, so `git blame` names lena.

## Step 3: Find the commit that introduced the value

`-S` takes a piece of text and lists the commits where the number of times it occurs changed. Put the text in quotes, and put the file after `--`.

```bash
git log -S "timeout: 90" --oneline -- settings.yml
```

```text
7fc910d Raise timeout for slow report exports
```

lena's commit is not in the list, because `timeout: 90` occurs once before it and once after it. Look at the one that is:

```bash
git show 7fc910d
```

```text
Author: omar

    Raise timeout for slow report exports

@@ -1,2 +1,2 @@
 retries: 2
-timeout: 30
+timeout: 90
```

This is the answer. omar raised the value from 30 to 90 because report exports were slow. If you want to lower it, you now know what to test.

> [!TIP] Look for the discussion
> On GitHub, open the commit page. If the commit came in through a pull request, the page links to it, and the reasons are often in the conversation there.

## A shortcut for changes in spacing

When only the indentation changed, `-w` tells `git blame` to ignore spaces and tabs:

```bash
git blame -w settings.yml
```

```text
31074ab6 (lena 2026-06-09 10:00:00 +0000 1) server:
^b83f194 (maya 2026-03-02 10:00:00 +0000 2)   retries: 2
7fc910db (omar 2026-04-14 10:00:00 +0000 3)   timeout: 90
```

Now each line shows the person who wrote its content. The `^` marks the oldest commit Git can see, which is usually the first one. If you cloned only part of the history, for example with `--depth 1`, older commits are missing and the name next to `^` may be wrong. `-w` does not help when a line was reworded, for example from single to double quotes. Use `-S` with the part that stayed the same.

## When the search finds nothing

`git log -S` prints nothing and reports no error when the text never occurred. Suppose you type the letter O instead of a zero:

```bash
git log -S "timeout: 9O" --oneline -- settings.yml
```

Copy the text from the file instead of typing it, and check these points:

- `-S` looks for the exact text, including spaces and capital letters. A shorter piece is easier to match, but it can miss the change you want: `git log -S "timeout"` lists only maya's first commit here, because the word itself was there from then on.
- `git log -G "timeout"` lists every commit with that text in an added or removed line. In this example that is all three. `-G` reads the text as a regular expression, so characters such as `.` and `(` have a special meaning.

If the search ends at a commit that only renamed the file, leave out `-- settings.yml`. Git then searches the whole repository and finds the change under the old name.

> [!INFO] These commands only read
> `git blame`, `git log` and `git show` do not change your files or your history. If the output fills the screen and seems stuck, press `q` to leave it.

## What to write in your issue or pull request

Name the commit that explains the value:

```text
The timeout was raised from 30 to 90 in 7fc910d because report exports were slow.
```

Avoid "lena set this to 90". It is wrong here, and despite its name `git blame` is for finding reasons.

## Further reading

- [git blame](https://git-scm.com/docs/git-blame) in the Git documentation
- [git log, options -S and -G](https://git-scm.com/docs/git-log) in the Git documentation
- [Viewing and understanding files](https://docs.github.com/en/repositories/working-with-files/using-files/viewing-and-understanding-files) on GitHub Docs, for the blame view in the browser
