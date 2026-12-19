---
title: "Common Beginner Issues"
description: "Solutions to the most frequent problems new contributors face"
readTime: "11 min read"
updated: "2026-12-20"
difficulty: "Beginner"
order: 1
---
Every new contributor faces similar challenges. Here are the most common issues and how to solve them quickly.

## Git and GitHub Issues

### Problem: 'Permission denied' when pushing

This usually means you're trying to push to the original repository instead of your fork.

```bash
# Check your remote URLs
git remote -v

# Should show your fork, not the original repo
# If wrong, update it:
git remote set-url origin https://github.com/YOUR_USERNAME/project-name.git
```

### Problem: Merge conflicts

When your branch conflicts with changes in the main branch:

```bash
# Update your main branch
git checkout main
git pull upstream main

# Rebase your feature branch
git checkout your-feature-branch
git rebase main

# Resolve conflicts in your editor, then:
git add .
git rebase --continue
```

## Project Setup Issues

### Problem: Dependencies won't install

1. Check if you have the right Node.js/Python version
2. Clear your package manager cache
3. Delete node_modules or virtual environment and reinstall
4. Check the project's README for specific requirements

```bash
# For Node.js projects
npm cache clean --force
rm -rf node_modules
npm install

# For Python projects
pip cache purge
rm -rf venv
python -m venv venv
source venv/bin/activate # or venv\Scripts\activate on Windows
pip install -r requirements.txt
```

## Common Local Setup Errors

These are the errors that most often stop people before they write any code. Each one has a quick fix.

### Problem: Wrong Node.js version

You see `Unsupported engine` warnings during `npm install`, or `npm run dev` crashes with a syntax error. Check your version with `node -v`. FirstIssue.dev needs Node.js 20 or newer, so install the current LTS release with a version manager such as nvm (or nvm-windows), then reinstall:

```bash
nvm install --lts
nvm use --lts
rm -rf node_modules
npm install
```

### Problem: `EACCES: permission denied` during `npm install`

npm is trying to write to a folder your user does not own, usually because something was installed with `sudo` earlier. Don't fix it with `sudo npm install`. Take back ownership of npm's cache, then try again:

```bash
sudo chown -R $(whoami) ~/.npm
npm install
```

If the error mentions a global folder such as `/usr/local/lib/node_modules`, install Node.js through nvm instead, which keeps everything inside your home folder.

### Problem: Missing `.env` file

The page is blank and the browser console shows `Missing Supabase environment variables`. Vite only reads variables from a `.env` file in the project root, so copy the example file and fill in your Supabase project URL and anon key:

```bash
cp .env.example .env
```

Restart `npm run dev` after editing `.env`, because Vite reads it only when it starts.

### Problem: Port `5173` already in use

Another dev server is still running. Vite prints `Port 5173 is in use, trying another one...` and starts on the next free port, such as `5174`, so open the address it prints. To free `5173` instead, stop the old server with `Ctrl + C` in its terminal, or find and stop the process:

```bash
# macOS / Linux
lsof -i :5173
kill <PID>

# Windows (PowerShell)
netstat -ano | findstr :5173
taskkill /PID <PID> /F
```

### Problem: `git push` rejected (non-fast-forward)

Git says `Updates were rejected because the remote contains work that you do not have locally`. Someone, or you on another machine, pushed to that branch first. Pull their commits on top of yours, then push again:

```bash
git pull --rebase origin <your-branch>
git push origin <your-branch>
```

> [!WARNING] Avoid Force-Pushing Shared Branches
> `git push --force` makes the error go away by deleting the commits on the remote. Only use it, as `git push --force-with-lease`, on your own feature branch after a rebase, never on `main`.

## Communication Issues

### Problem: No response from maintainers

- Wait at least 3-5 days before following up
- Check if the project is actively maintained
- Look for alternative communication channels (Discord, Slack)
- Consider contributing to a more active project

> [!INFO] Patience is Key
> Remember that most maintainers are volunteers with day jobs. Give them time to respond, especially on weekends and holidays.
