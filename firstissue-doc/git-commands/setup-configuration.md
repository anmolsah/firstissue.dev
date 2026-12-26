---
title: "Setup, Configuration & Repository Creation"
description: "Essential commands to set up Git, configure user information, and create or obtain repositories"
readTime: "7 min read"
updated: "2026-12-20"
difficulty: "Beginner"
order: 1
---
These commands are used to set up Git, configure user information, and create or obtain a working repository.

## Configuration Commands

- `git config --global user.name "Name"` - Sets your username for all repositories on your system
- `git config --global user.email "email"` - Sets your email address for all repositories
- `git config --list` - Lists all your current configuration settings

```bash
# Set your identity
git config --global user.name "John Doe"
git config --global user.email "john@example.com"

# View all configurations
git config --list
```

## Repository Creation

- `git init` - Initializes a new, empty Git repository in the current directory
- `git clone <url>` - Creates a local copy of a remote repository

```bash
# Initialize a new repository
git init

# Clone an existing repository
git clone https://github.com/username/repository.git
```

> [!INFO] First Time Setup
> Always configure your username and email before making your first commit. This information is attached to every commit you make.

## Windows and WSL2 Git Setup

Windows and Windows Subsystem for Linux (WSL2) can both run Git, but they use different environments and may have separate Git configuration files. Choose the environment you use for a project and run the commands in that environment's terminal.

### Choose a line-ending setting

Windows commonly uses CRLF line endings, while Linux and many repositories use LF. An inconsistent setup can make Git show large diffs even when you have changed very little.

**Git for Windows (PowerShell or Git Bash):**

```bash
git config --global core.autocrlf true
```

This converts LF to CRLF when checking files out on Windows and converts CRLF back to LF when committing.

**Git inside WSL2:**

```bash
git config --global core.autocrlf input
```

This converts CRLF to LF when committing, without converting LF files to CRLF when checking them out.

> [!TIP] Prefer the repository's rules
> If the project contains a `.gitattributes` file, follow its line-ending rules. Repository-level attributes provide a consistent policy for everyone and should take precedence over changing files to fix a local display problem.

To inspect your current setting and where it comes from, run:

```bash
git config --show-origin --get core.autocrlf
```

### Configure Git Credential Manager

Credential Manager stores and retrieves your Git credentials securely so you do not have to put a password or token in a remote URL.

**On Windows:** Git for Windows includes Git Credential Manager. Set it as the credential helper if it is not already configured:

```bash
git config --global credential.helper manager
```

**Inside WSL2:** Install Git Credential Manager for your Linux distribution by following its official installation instructions, then configure it from the WSL terminal:

```bash
git-credential-manager configure
```

Do not paste a personal access token into a command, commit it to a file, or save it in a repository remote URL. If the `git-credential-manager` command is not found, confirm that it is installed in the same environment where you run Git.

### Avoid mixing Windows and WSL filesystems

- If you work in WSL2, keep Linux-based projects in your WSL home directory (for example, `~/projects/my-app`) and use the WSL terminal's Git.
- If you work with a project under a Windows path (for example, `C:\Users\you\projects`), use Git for Windows consistently.
- Avoid switching between Windows Git and WSL Git on the same working copy unless you understand how their configuration, file permissions, and line endings interact.

### Troubleshoot unexpected line-ending changes

If a file appears modified immediately after checkout or a branch switch:

1. Check the repository's `.gitattributes` file and your `core.autocrlf` setting.
2. Inspect the actual changes before staging anything:

```bash
git status
git diff --check
git diff
```

If the diff contains only line-ending changes, do not commit it as a code change. Restore only files you did not intentionally edit, after confirming that you will not lose local work:

```bash
git restore -- path/to/file
```

If you are unsure which Git installation or configuration is active, check:

```bash
which git
git --version
git config --show-origin --get core.autocrlf
```

In PowerShell, use `where.exe git` instead of `which git`.
