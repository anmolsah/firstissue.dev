// Reviewed public sources only. Keep one stable citation URL per article.
// Never crawl links found in a document or fetch user-supplied URLs.
function pages(category, type, base, slugs, suffix = '') {
  return slugs.trim().split(/\s+/).map(slug => ({ category, type, url: base + slug + suffix }));
}

const git = 'https://git-scm.com/';
const gh = 'https://docs.github.com/en/';
const cli = 'https://cli.github.com/manual/gh_';
const raw = 'https://raw.githubusercontent.com/';

const codingGuides = [
  ...pages('Coding and debugging', 'raw-md', raw + 'microsoft/TypeScript-Website/v2/packages/documentation/copy/en/handbook-v2/', `
    Basics Everyday%20Types Narrowing More%20on%20Functions Object%20Types Type%20Manipulation/Generics
  `, '.md'),
  ...pages('Coding and debugging', 'raw-md', raw + 'reactjs/react.dev/main/src/content/learn/', `
    index writing-markup-with-jsx passing-props-to-a-component rendering-lists conditional-rendering
    responding-to-events state-a-components-memory updating-objects-in-state updating-arrays-in-state
    synchronizing-with-effects you-might-not-need-an-effect reusing-logic-with-custom-hooks typescript
  `, '.md'),
  ...pages('Coding and debugging', 'raw-md', raw + 'mdn/content/main/files/en-us/web/javascript/guide/', `
    grammar_and_types control_flow_and_error_handling loops_and_iteration functions using_promises
    modules working_with_objects indexed_collections
  `, '/index.md'),
  ...pages('Coding and debugging', 'rst', raw + 'pytest-dev/pytest/main/doc/en/', `
    getting-started how-to/assert how-to/fixtures how-to/parametrize how-to/usage
  `, '.rst'),
  ...pages('Coding and debugging', 'manual', 'https://go.dev/doc/tutorial/', `
    getting-started create-module call-module-code handle-errors random-greeting greetings-multiple-people
    add-a-test compile-install
  `),
];

export const externalGuides = [
  ...codingGuides,
  ...pages('Contributor articles', 'article', 'https://opensource.com/article/', `
    18/4/get-started-open-source-project 17/5/making-your-first-open-source-contribution
    18/1/step-step-guide-git 21/4/cherry-picking-git 22/11/git-tips-technical-writers
    19/5/tips-managing-community 19/12/open-source-contributors 17/6/github-driven-development
    22/4/git-tips 17/1/how-get-started-open-source-programmer 22/4/our-favorite-git-commands
  `),
  ...pages('Contributor articles', 'article', 'https://github.blog/', `
    developer-skills/github/beginners-guide-to-github-creating-a-pull-request/
    developer-skills/github/how-to-write-the-perfect-pull-request/
    open-source/maintainers/four-steps-toward-building-an-open-source-community/
    open-source/maintainers/5-tips-for-promoting-your-open-source-project/
    open-source/social-impact/contributing-to-open-source-at-github/
  `),
  ...pages('Git Commands', 'git-scm', git + 'docs/', `
    git-config git-status git-switch git-restore git-revert git-show git-clean git-rm git-mv git-grep
    git-shortlog git-describe git-range-diff git-format-patch git-send-email git-am git-apply git-request-pull
    git-ls-files git-check-ignore git-check-attr git-sparse-checkout git-rerere git-rev-parse git-rev-list
    git-maintenance git-help git-credential gitcredentials git-merge-base git-notes git-difftool git-mergetool
    gitignore gitattributes githooks gitmodules gitglossary gitworkflows gittutorial gitfaq
  `),
  ...pages('Pro Git', 'git-book', git + 'book/en/v2/', `
    Getting-Started-About-Version-Control Getting-Started-What-is-Git%3F Getting-Started-Installing-Git
    Getting-Started-First-Time-Git-Setup Getting-Started-Getting-Help Git-Basics-Getting-a-Git-Repository
    Git-Basics-Recording-Changes-to-the-Repository Git-Basics-Viewing-the-Commit-History
    Git-Basics-Working-with-Remotes Git-Branching-Branches-in-a-Nutshell Git-Branching-Branch-Management
    Git-Branching-Remote-Branches Git-Branching-Rebasing Distributed-Git-Distributed-Workflows
    Distributed-Git-Maintaining-a-Project GitHub-Account-Setup-and-Configuration GitHub-Contributing-to-a-Project
    GitHub-Maintaining-a-Project Git-Tools-Revision-Selection Git-Tools-Searching Git-Tools-Debugging-with-Git
    Git-Tools-Submodules Git-Tools-Credential-Storage Customizing-Git-Git-Configuration
    Customizing-Git-Git-Attributes Customizing-Git-Git-Hooks
  `),
  ...pages('GitHub CLI', 'gh-cli', cli, `
    auth_login auth_status auth_setup-git auth_switch auth_logout config_set config_get alias_set
    repo_view repo_sync repo_create repo_set-default issue_comment issue_edit issue_status issue_close
    issue_reopen pr_checks pr_diff pr_status pr_comment pr_review pr_edit pr_ready pr_update-branch
    pr_revert search_issues search_prs search_repos search_code run_view run_list run_rerun
    workflow_view workflow_run release_create release_view codespace_create codespace_ssh
  `),
  ...pages('GitHub Docs', 'github-docs', gh, `
    get-started/git-basics/setting-your-username-in-git
    account-and-profile/how-tos/email-preferences/setting-your-commit-email-address
    get-started/git-basics/managing-remote-repositories
    get-started/using-git/dealing-with-non-fast-forward-errors
    get-started/getting-started-with-git/configuring-git-to-handle-line-endings
    get-started/using-git/troubleshooting-the-2-gb-push-limit
    get-started/using-git/splitting-a-subfolder-out-into-a-new-repository
    get-started/learning-about-github/github-glossary
    get-started/exploring-projects-on-github/finding-ways-to-contribute-to-open-source-on-github
    get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax
    get-started/writing-on-github/working-with-advanced-formatting/creating-and-highlighting-code-blocks
    get-started/writing-on-github/working-with-advanced-formatting/creating-diagrams
    authentication/connecting-to-github-with-ssh/testing-your-ssh-connection
    authentication/connecting-to-github-with-ssh/adding-a-new-ssh-key-to-your-github-account
    authentication/troubleshooting-ssh/error-permission-denied-publickey
    authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens
    authentication/keeping-your-account-and-data-secure/about-authentication-to-github
    search-github/searching-on-github/searching-issues-and-pull-requests
    search-github/searching-on-github/searching-for-repositories
    search-github/github-code-search/understanding-github-code-search-syntax
    pull-requests/collaborating-with-pull-requests/working-with-forks/configuring-a-remote-repository-for-a-fork
    pull-requests/how-tos/create-pull-requests/creating-a-pull-request-from-a-fork
    pull-requests/collaborating-with-pull-requests/reviewing-changes-in-pull-requests/reviewing-proposed-changes-in-a-pull-request
    pull-requests/how-tos/create-pull-requests/requesting-a-pull-request-review
    pull-requests/collaborating-with-pull-requests/proposing-changes-to-your-work-with-pull-requests/keeping-your-pull-request-in-sync-with-the-base-branch
    pull-requests/collaborating-with-pull-requests/incorporating-changes-from-a-pull-request/about-pull-request-merges
    pull-requests/committing-changes-to-your-project/troubleshooting-commits/why-are-my-commits-linked-to-the-wrong-user
    repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners
    repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches
    repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets
    communities/setting-up-your-project-for-healthy-contributions/adding-a-code-of-conduct-to-your-project
    communities/using-templates-to-encourage-useful-issues-and-pull-requests/configuring-issue-templates-for-your-repository
    communities/using-templates-to-encourage-useful-issues-and-pull-requests/creating-a-pull-request-template-for-your-repository
    codespaces/setting-up-your-project-for-codespaces/introduction-to-dev-containers
    contributing/collaborating-on-github-docs/about-contributing-to-github-docs
  `),
  ...pages('GitHub Actions', 'github-docs', gh + 'actions/', `
    concepts/workflows-and-actions/workflows concepts/workflows-and-actions/contexts
    concepts/workflows-and-actions/dependency-caching concepts/workflows-and-actions/workflow-artifacts
    reference/workflows-and-actions/workflow-syntax reference/workflows-and-actions/expressions
    reference/workflows-and-actions/events-that-trigger-workflows tutorials/create-an-example-workflow
    tutorials/build-and-test-code/nodejs tutorials/build-and-test-code/python
    tutorials/build-and-test-code/go tutorials/build-and-test-code/java-with-maven
    tutorials/build-and-test-code/rust how-tos/write-workflows/choose-what-workflows-do/use-secrets
    how-tos/write-workflows/choose-what-workflows-do/run-job-variations
    how-tos/manage-workflow-runs/re-run-workflows-and-jobs
  `),
  ...pages('Code review', 'raw-md', raw + 'google/eng-practices/master/review/', `
    developer/handling-comments reviewer/standard reviewer/looking-for reviewer/speed
    reviewer/comments reviewer/navigate reviewer/pushback
  `, '.md'),
  ...pages('Project setup and testing', 'raw-md', raw + 'npm/cli/latest/docs/lib/content/commands/', `
    npm-ci npm-install npm-run npm-test npm-start npm-link npm-ls npm-explain npm-cache npm-config
  `, '.md'),
  ...pages('Project setup and testing', 'raw-md', raw + 'npm/cli/latest/docs/lib/content/configuring-npm/', `
    package-json package-lock-json npmrc
  `, '.md'),
  ...pages('Project setup and testing', 'rst', raw + 'python/cpython/3.14/Doc/', `
    tutorial/venv tutorial/errors tutorial/modules library/venv library/unittest library/doctest
  `, '.rst'),
  ...pages('Project setup and testing', 'manual', 'https://doc.rust-lang.org/cargo/', `
    getting-started/first-steps guide/working-on-an-existing-project commands/cargo-build commands/cargo-test
    commands/cargo-check reference/workspaces
  `, '.html'),
  ...pages('Contributor handbooks', 'raw-md', raw, `
    kubernetes/community/master/contributors/guide/README.md
    kubernetes/community/master/contributors/guide/pull-requests.md
    kubernetes/community/master/contributors/guide/github-workflow.md
    kubernetes/community/main/community-membership.md
    nodejs/node/main/doc/contributing/building-node-with-ninja.md
    nodejs/node/main/doc/contributing/writing-tests.md
    nodejs/node/main/doc/contributing/collaborator-guide.md
    microsoft/vscode/main/CONTRIBUTING.md
    facebook/react/main/CONTRIBUTING.md
    vitejs/vite/main/CONTRIBUTING.md
    vuejs/core/main/.github/contributing.md
    django/django/main/CONTRIBUTING.rst
  `).map(t => t.url.endsWith('.rst') ? { ...t, type: 'rst' } : t),
];
