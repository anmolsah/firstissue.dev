---
title: "Signing Commits with SSH or GPG"
description: "Get the Verified badge on GitHub by signing your commits with an SSH or GPG key on macOS, Linux, or Windows."
readTime: "9 min read"
updated: "2026-12-20"
difficulty: "Intermediate"
order: 8
---

## Overview

Anyone can set any name and email in their Git config, so a commit that shows your name does not prove you wrote it. Signing a commit with a private key that only you hold does. GitHub checks the signature against the public key on your account and shows a Verified badge next to the commit.

Most projects do not require signed commits. Some protect their branches so that only signed commits can be merged, and the contributing guide usually says so.

> [!INFO] Signing Is Not the Same as Sign-Off
> `git commit -S` (capital S) adds a cryptographic signature. `git commit -s` (lowercase s) only adds a "Signed-off-by" line of text, which projects with a DCO ask for. A project can require either one, or both.

## Choose SSH or GPG

You only need one of them. Both give you the same Verified badge.

- Choose SSH if you are not sure. It needs no extra software, and you can reuse the key you already push with. It requires Git 2.34 or newer.
- Choose GPG if a project asks for it, if you already have a GPG key, or if you need keys that can expire.

Run all the commands below in Terminal on macOS or Linux, and in Git Bash on Windows. Start by checking your Git version and the email on your commits:

```bash
git --version
git config --global user.email
```

That email must be a verified address on your GitHub account, or your GitHub noreply address. You can check both on GitHub under Settings -> Emails.

## Option 1: Sign with an SSH Key

### Find or create a key

Look for an existing key first:

```bash
ls ~/.ssh/*.pub
```

If `id_ed25519.pub` is listed, skip to the next step. If not, create a key and set a passphrase when asked:

```bash
ssh-keygen -t ed25519 -C "you@example.com"
```

### Tell Git to sign with it

```bash
# Use SSH instead of the default, GPG
git config --global gpg.format ssh

# Point to your public key
git config --global user.signingkey ~/.ssh/id_ed25519.pub

# Sign every commit from now on
git config --global commit.gpgsign true
```

The setting is called `commit.gpgsign` even when you sign with SSH.

### Add the key to GitHub

Print your public key and copy the whole line:

```bash
cat ~/.ssh/id_ed25519.pub
```

1. On GitHub, open Settings -> SSH and GPG keys.
2. Click New SSH key and enter a title.
3. Change the key type to Signing Key.
4. Paste the key and click Add SSH key.

> [!WARNING] Add the Key a Second Time
> GitHub treats authentication and signing keys separately. If you already use this key to push, you still have to add it again with the type set to Signing Key, or your commits will show as Unverified.

## Option 2: Sign with a GPG Key

### Install GPG

- macOS: run `brew install gnupg pinentry-mac`.
- Linux: GPG is usually installed already. If not, install the `gnupg` package with your package manager.
- Windows: Git for Windows includes GPG, so it already works in Git Bash.

### Create a key

```bash
gpg --full-generate-key
```

Accept the default key type and size, and enter the same email address that your commits use. Then list your keys:

```bash
gpg --list-secret-keys --keyid-format=long
```

The key ID is the part after the slash on the `sec` line. In this example it is `3AA5C34371567BD2`:

```text
sec   ed25519/3AA5C34371567BD2 2026-12-20 [SC]
```

### Tell Git to sign with it

Replace the example ID with your own:

```bash
# Go back to the default format, in case you set up SSH signing before
git config --global gpg.format openpgp

git config --global user.signingkey 3AA5C34371567BD2
git config --global commit.gpgsign true
```

### Add the key to GitHub

Print the public key:

```bash
gpg --armor --export 3AA5C34371567BD2
```

1. Copy everything, including the BEGIN and END lines.
2. On GitHub, open Settings -> SSH and GPG keys.
3. Click New GPG key and enter a title.
4. Paste the key and click Add GPG key.

> [!CRITICAL] Never Share a Private Key
> Only upload public keys. An SSH public key is in the file ending in `.pub`. A GPG public key starts with "BEGIN PGP PUBLIC KEY BLOCK". If a private key ever leaves your computer, stop using it and create a new one.

## Check That It Works

Make an empty test commit in any practice repository, then print its signature status:

```bash
git commit --allow-empty -m "test: signed commit"
git log -1 --format='%G?'
```

With GPG, `G` means the signature is good and `N` means there is no signature.

With SSH, Git also needs a list of the keys you trust before it can check signatures on your computer. Until you create one, it prints `N` and an error about `gpg.ssh.allowedSignersFile`, even though the commit is signed. GitHub does not need this file. To create it:

```bash
echo "$(git config user.email) $(cat ~/.ssh/id_ed25519.pub)" >> ~/.ssh/allowed_signers
git config --global gpg.ssh.allowedSignersFile ~/.ssh/allowed_signers
```

Finally, push a commit to your fork and open its commit list on GitHub. You should see the Verified badge next to it.

## Sign Commits You Already Made

Turning on signing only affects new commits. To sign the latest commit on your branch:

```bash
git commit --amend --no-edit -S
```

To sign every commit on your feature branch that is not in `main` yet:

```bash
git rebase --force-rebase -S main
```

Both commands rewrite commits. If you had already pushed the branch, update it with `git push --force-with-lease`. Only do this on your own feature branch, never on a shared one.

## Troubleshooting

### GitHub shows Unverified

- The public key is not on your GitHub account, or an SSH key was added only as an Authentication Key.
- The email on the commit is not a verified address on your account. Check it with `git log -1 --format='%ce'`.
- With GPG, the email on the commit does not match the email in the key.

### Error: gpg failed to sign the data

On macOS and Linux, GPG often cannot ask for your passphrase because it does not know which terminal to use. Run this, then commit again:

```bash
export GPG_TTY=$(tty)
```

If that fixes it, add the line to `~/.zshrc` or `~/.bashrc` to make it permanent. On macOS you can use a passphrase window instead:

```bash
mkdir -p ~/.gnupg
echo "pinentry-program $(which pinentry-mac)" >> ~/.gnupg/gpg-agent.conf
gpgconf --kill gpg-agent
```

### Error: No secret key

Git cannot find the key you configured. Compare the output of these two commands, and set `user.signingkey` again if the IDs differ:

```bash
git config --global user.signingkey
gpg --list-secret-keys --keyid-format=long
```

On Windows, this also happens if you created the key with Gpg4win, because it keeps its keys separately from the GPG that comes with Git. Run `where.exe gpg` in PowerShell to find the Gpg4win copy, then point Git to it:

```bash
git config --global gpg.program "C:/path/to/gpg.exe"
```

## Turn Signing Off

```bash
# For one commit
git commit --no-gpg-sign -m "your message"

# For all future commits
git config --global --unset commit.gpgsign
```

Commits that GitHub has already verified keep their badge, even if you later remove the key from your account.
