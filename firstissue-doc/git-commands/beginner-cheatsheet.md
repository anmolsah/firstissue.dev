---

title: "Git Cheat Sheet for First-Time Contributors"

description: "A beginner-friendly quick reference to the 10 Git commands you'll use when contributing to open-source projects."

readTime: "5 min read"

updated: "2026-12-01"

difficulty: "Beginner"

order: 10

---



## Overview



Git helps you track changes to your code and collaborate with other developers. When contributing to an open-source project, you'll use Git to download the repository, create a branch, save your changes, and share your work through a pull request.



This cheat sheet covers 10 essential Git commands for first-time contributors. Keep it handy whenever you're working on your first contribution!



## Git Commands Quick Reference



| Command | What it does | Example |

| --- | --- | --- |

| `git clone` | Downloads a repository from a remote server to your computer. | `git clone https://github.com/user/project.git` |

| `git checkout -b` | Creates a new branch and switches to it. | `git checkout -b docs/update-readme` |

| `git status` | Shows your current branch and the files that have changed. | `git status` |

| `git add` | Stages changes so they can be included in your next commit. | `git add README.md` |

| `git commit -m` | Saves staged changes with a descriptive message. | `git commit -m "docs: update README"` |

| `git push` | Uploads your local commits to a remote repository. | `git push -u origin docs/update-readme` |

| `git pull upstream main` | Fetches and merges changes from the original repository's main branch. | `git pull upstream main` |

| `git diff` | Shows changes that haven't been staged yet. | `git diff` |

| `git log --oneline` | Displays the commit history in a compact format. | `git log --oneline` |

| `git stash` | Temporarily saves uncommitted changes so you can work on something else. | `git stash` |



## Step-by-Step Guide



### 1. Download the repository



Use `git clone` to create a local copy of the project.



```bash

git clone https://github.com/user/project.git

```



Replace the URL with the repository you want to contribute to.



### 2. Create a branch



Before making changes, create a separate branch for your contribution.



```bash

git checkout -b docs/update-readme

```



The `-b` flag creates the branch and switches to it. Use a descriptive branch name that explains your work.



### 3. Check your changes



After editing files, run:



```bash

git status

```



This shows which files are modified, staged, or untracked.



To see the actual changes, use:



```bash

git diff

```



Review the output before committing.



### 4. Stage and commit your work



Stage the file you changed:



```bash

git add README.md

```



Then save the staged changes:



```bash

git commit -m "docs: update README"

```



A good commit message briefly describes what you changed.



### 5. Push your branch



Upload your branch to your remote repository:



```bash

git push -u origin docs/update-readme

```



The `-u` flag sets the upstream branch, making future pushes easier. After the first push, you can usually use `git push`.



### 6. Keep your branch up to date



If you have configured the original repository as a remote named `upstream`, you can bring its latest changes into your current branch:



```bash

git pull upstream main

```



This fetches and merges changes from the `main` branch of the original repository.



### 7. Review your commit history



To see a compact list of previous commits:



```bash

git log --oneline

```



This is useful for checking whether your commit was created successfully.



## Common Pitfalls



- **Making changes on the main branch:** Create a separate branch before editing files.

- **Forgetting to stage files:** Run `git status` to check whether your changes have been staged.

- **Committing without reviewing:** Use `git diff` before staging and committing your work.

- **Pushing to the wrong remote:** Check your remotes with `git remote -v`. When contributing from a fork, `origin` usually points to your fork and `upstream` points to the original repository.

- **Using `git pull upstream main` without an upstream remote:** If the remote is missing, add it with `git remote add upstream https://github.com/OWNER/REPOSITORY.git`, replacing the URL with the original repository.

- **Losing track of stashed changes:** After running `git stash`, use `git stash list` to see saved changes and `git stash pop` to restore the most recent stash.



> [!TIP] Beginner Best Practice

> Run `git status` frequently. It helps you understand what Git is tracking and makes it easier to catch mistakes before committing or pushing your work.
