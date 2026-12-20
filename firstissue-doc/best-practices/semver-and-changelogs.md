---
title: "Semantic Versioning and Changelogs"
description: "Understand MAJOR.MINOR.PATCH, breaking changes, prerelease versions, Conventional Commits, and readable release notes."
readTime: "8 min read"
updated: "2026-12-20"
difficulty: "Beginner"
order: 5
---

When a project publishes a new version, users need to know whether an update may affect their existing integrations and what has changed. Semantic Versioning (SemVer) gives version numbers a consistent meaning. A changelog records the changes that matter to people using or maintaining the project.

## 1. Understand MAJOR.MINOR.PATCH

For software with a stable public API, SemVer uses three numbers in the form `MAJOR.MINOR.PATCH`, for example `2.4.1`.

- **MAJOR** — increase it when you make an incompatible change to the public API. Example: `2.4.1` → `3.0.0`.
- **MINOR** — increase it when you add functionality in a backward-compatible way. Example: `2.4.1` → `2.5.0`.
- **PATCH** — increase it when you make a backward-compatible bug fix. Example: `2.4.1` → `2.4.2`.

A normal SemVer version has the form `X.Y.Z`. Its numeric parts must be non-negative integers without leading zeroes. When a version has been published, do not change the contents of that release; publish a new version instead.

> [!INFO] Compatibility is about the public contract
> A change is breaking when users who rely on the project's declared public API must change their code or workflow to keep using it. Internal refactoring that preserves that contract does not automatically require a major release.

## 2. Define the public API first

SemVer works only when a project explains what it considers public. Depending on the project, the public API may include:

- Exported functions, classes, types, and modules.
- Documented command-line commands, options, and exit codes.
- Supported configuration keys and their documented defaults.
- Public HTTP endpoints, request formats, and response formats.
- Extension points or interfaces that other packages are expected to implement.

Document the supported contract and any compatibility promises. Avoid treating every internal implementation detail as a promise to users.

Version `1.0.0` defines the public API for a stable release. Before `1.0.0`, SemVer describes the `0.y.z` series as initial development: the public API should not be assumed stable, and incompatible changes may happen. A project can still make stronger promises during this period, but it should state them clearly.

## 3. Recognize breaking changes

Examples that may require a MAJOR version increase after `1.0.0` include:

- Removing or renaming a public function, command, configuration key, or endpoint.
- Changing a public function so previously valid arguments are no longer accepted.
- Changing a response or output format in a way that breaks existing consumers.
- Raising the minimum supported runtime in a way that excludes users covered by the previous support policy.
- Changing a documented default so existing integrations behave incompatibly.

The right decision depends on the project's published compatibility guarantees. A project may define additional rules for plug-ins, command-line interfaces, configuration files, or data formats.

## 4. Choose a version from the whole release

Imagine a library is currently at `1.6.3`:

- Fix a crash without changing the public API: likely `1.6.4` (PATCH).
- Add an optional, backward-compatible public method: likely `1.7.0` (MINOR).
- Rename a required public method: likely `2.0.0` (MAJOR).
- Publish a test candidate for the next major release: for example, `2.0.0-rc.1`.

These are examples, not a substitute for a project's release policy. Consider all changes included in a release, not only the last commit. A release containing one breaking change needs a MAJOR increase even if it also contains bug fixes and new features.

## 5. Understand pre-release versions and build metadata

SemVer allows optional identifiers after the patch number:

- **Pre-release versions** use a hyphen, such as `2.0.0-alpha.1`, `2.0.0-beta.2`, or `2.0.0-rc.1`.
- **Build metadata** uses a plus sign, such as `2.0.0+build.45`.

A pre-release version has lower precedence than the corresponding final version. For example, `2.0.0-rc.1` comes before `2.0.0`. When pre-release identifiers are compared, numeric identifiers are compared numerically; numeric identifiers have lower precedence than non-numeric identifiers.

Build metadata can identify a build or commit, but it does not affect version precedence. For example, `2.0.0+build.45` and `2.0.0+build.46` have equal SemVer precedence.

> [!TIP] Keep release candidates distinct
> Use pre-release identifiers for versions that are not yet final. Publish the normal version only when the project is ready to make that release.

## 6. Write a useful CHANGELOG.md

A changelog is a human-readable, curated record of notable changes. It is not necessarily a copy of every commit message. Summarize what users, operators, and contributors need to know.

A common structure starts with an `Unreleased` section and then lists published versions in reverse chronological order (newest first):

```markdown
# Changelog

All notable changes to this project are documented here.

## [Unreleased]

### Added
- Add support for exporting filtered results.

### Fixed
- Prevent the CLI from failing when the optional path is omitted.

## [1.7.0] - 2026-12-20

### Added
- Add an optional CSV export method.

### Changed
- Improve validation messages for invalid configuration.

## [1.6.4] - 2026-11-30

### Fixed
- Correctly handle empty search results.
```

Common categories from Keep a Changelog include:

- **Added:** new features.
- **Changed:** changes to existing functionality.
- **Deprecated:** features that are still available but are planned for removal.
- **Removed:** features that have been removed.
- **Fixed:** bug fixes.
- **Security:** security-related changes. Follow the project's security disclosure policy when documenting them.

Keep the newest release at the top. Use a consistent date format such as `YYYY-MM-DD`, and write entries from the user's point of view. If users need to change configuration or code, include a migration note and a short example.

> [!TIP] Write for someone upgrading
> Explain the effect of a change, not only the internal file or function that was edited. A note such as "The `--output` option now accepts a directory" is more useful to users than "Updated the CLI parser."

## 7. Use Conventional Commits as a release aid

Conventional Commits is a convention for structuring commit messages. A common format is:

```text
<type>[optional scope][!]: <description>

[optional body]

[optional footer(s)]
```

Examples:

```text
feat(api): add CSV export endpoint
fix(cli): handle an empty configuration path
docs: explain the upgrade process
refactor(parser): simplify token handling
feat!: remove the legacy authentication option
```

Common types include `feat` for a feature, `fix` for a bug fix, `docs` for documentation, `test` for tests, `refactor` for restructuring, `perf` for performance improvements, and `build` or `ci` for build and automation changes.

### Communicate breaking changes

A `!` after the type or scope marks a breaking change. Explain the impact in the message body or in a `BREAKING CHANGE:` footer:

```text
feat(config)!: rename the outputDirectory option

BREAKING CHANGE: Replace `outputDirectory` with `outputDir` in configuration files.
```

Conventional Commits can help maintainers prepare changelogs and automate release workflows. Some release tools map `feat` to a MINOR increase, `fix` to a PATCH increase, and breaking changes to a MAJOR increase. That mapping is a project or tool policy, not a replacement for checking the public API and the complete release.

## 8. A practical release checklist

Before publishing a release, maintainers can:

1. Review the changes since the previous release.
2. Identify public API changes and check compatibility promises.
3. Choose the version according to SemVer and the project's release policy.
4. Update `CHANGELOG.md` with clear, user-facing summaries and the release date.
5. Add migration notes for changes that require user action.
6. Run the project's tests, build, and release checks.
7. Tag and publish the release using the documented process.

Do not publish a version or create a release tag in a project unless you have maintainer authorization.

## Further reading

- [Semantic Versioning 2.0.0](https://semver.org/)
- [Keep a Changelog](https://keepachangelog.com/en/2.0.0/)
- [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/)
