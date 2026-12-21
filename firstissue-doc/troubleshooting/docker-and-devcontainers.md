---
title: "Docker, Dev Containers, and Codespaces for Contributors"
description: "Set up a project consistently with Docker Compose, Visual Studio Code Dev Containers, or GitHub Codespaces."
readTime: "9 min read"
updated: "2026-12-20"
difficulty: "Beginner"
order: 6
---

Some open-source projects need more than a language runtime to run locally. They may depend on a database, cache, message broker, or a specific system library. Docker-based development environments help contributors use a repeatable setup instead of installing every dependency directly on their computer.

This guide introduces three related tools:

- **Docker Compose:** Starts and connects the services a project needs.
- **Visual Studio Code Dev Containers:** Opens a development environment inside a container, often using Docker Compose.
- **GitHub Codespaces:** Provides a hosted development environment that can use a repository's Dev Container configuration.

These tools are related but not interchangeable. Follow the project's documented setup first; a repository may use only one of them.

## 1. Check the project prerequisites

Before installing anything, inspect the repository for setup instructions and configuration files:

- `compose.yaml`, `compose.yml`, or `docker-compose.yml` may define services for Docker Compose.
- `Dockerfile` describes how to build a container image.
- `.devcontainer/devcontainer.json` configures a VS Code Dev Container or Codespaces environment.
- `.env.example` may document environment variables required for local development.
- `README.md` or `CONTRIBUTING.md` should explain the supported workflow.

Install Docker Desktop or Docker Engine with the Compose plugin as appropriate for your operating system. If the project uses VS Code Dev Containers, install Visual Studio Code and the Dev Containers extension too.

> [!WARNING] Check project trust and resource requirements
> Containers still run software from the repository and may access mounted files, network services, or environment variables. Read unfamiliar Dockerfiles and Compose files before running them. Check disk, memory, and port requirements before starting several services.

## 2. Start services with Docker Compose

From the repository root, check which Compose file the project documents. If it uses the default `compose.yaml` or `docker-compose.yml`, start its services with:

```bash
# Build images when needed and start services in the background
docker compose up --build -d

# See which services are running
docker compose ps

# Follow service logs
docker compose logs -f
```

If the project uses a non-default Compose file, pass it with `-f`, for example `docker compose -f compose.dev.yaml up --build -d`.

### Useful day-to-day commands

```bash
# Follow logs for one service
docker compose logs -f app

# Open a shell in a running service (if it includes a shell)
docker compose exec app sh

# Stop and remove containers and the default network
docker compose down
```

Replace `app` with the actual service name from the project's Compose file. Some minimal images do not include `sh` or other interactive tools.

### Understand volumes and persistent data

Compose projects may use named volumes to keep database or application data between container restarts. `docker compose down` normally preserves named volumes. The `docker compose down --volumes` command removes declared named volumes and can permanently delete local development data.

> [!CRITICAL] Do not remove volumes casually
> Avoid `docker compose down --volumes` unless you intentionally want to delete the project's local persistent data and have checked whether it needs to be backed up.

## 3. Configure environment variables safely

Projects often provide an `.env.example` file. Read it to understand the required variables, then follow the project instructions to create a local `.env` file if needed:

```bash
# Example only: use this if the project documents this filename
cp .env.example .env
```

Replace placeholder values with local development values. Do not copy production credentials into a development environment.

- Check whether `.env` is ignored by Git before adding any secrets.
- Never commit passwords, access tokens, private keys, or real customer data.
- Do not assume every variable in `.env.example` is safe to publish; inspect values and descriptions.
- If a required value is unclear, ask the maintainers rather than inventing a production credential.

## 4. Open the project in a VS Code Dev Container

A Dev Container describes the tools, extensions, settings, and services needed for a consistent development environment. The configuration usually lives in `.devcontainer/devcontainer.json` and may refer to a `Dockerfile` or Compose file.

### Open an existing configuration

1. Install and start Docker Desktop or Docker Engine.
2. Install Visual Studio Code and the Dev Containers extension.
3. Open the repository folder in VS Code.
4. Open the Command Palette and choose **Dev Containers: Reopen in Container**.
5. Wait for the image to build and the container to start.
6. Open a terminal inside the container and follow the project's setup instructions.

The first build may take several minutes because Docker may need to download base images and install dependencies.

### Understand a basic devcontainer.json

Here is a simplified example for a project that already has a Compose service named `app`:

```json
{
  "name": "Project Development",
  "dockerComposeFile": "../compose.yaml",
  "service": "app",
  "workspaceFolder": "/workspace",
  "forwardPorts": [3000],
  "postCreateCommand": "npm install"
}
```

This is illustrative, not a drop-in configuration. The Compose path, service name, workspace mount, port, and setup command must match the repository. Do not add a `postCreateCommand` that runs destructive operations or assumes access to production systems.

Common properties include:

- `dockerComposeFile`: Compose file used to create the development environment.
- `service`: Compose service that VS Code should attach to.
- `workspaceFolder`: Path to the repository inside the container.
- `forwardPorts`: Container ports to make available on the host.
- `postCreateCommand`: Setup command run after the container is created.

## 5. Use GitHub Codespaces

Codespaces provides a hosted development environment in a browser or supported editor. If the repository contains a compatible `.devcontainer/devcontainer.json`, Codespaces can use it to configure the environment.

1. Open the repository on GitHub.
2. Use the **Code** menu and open the **Codespaces** tab.
3. Create a codespace from the branch you intend to work on.
4. Wait for the environment to build and open.
5. Follow the repository's setup steps in the integrated terminal.

If the repository does not provide a Dev Container configuration, Codespaces may use a default environment. Check the project instructions before assuming all dependencies are installed.

### Keep hosted environments secure and under control

- Use only the secrets required for the task and grant the minimum necessary access.
- Do not store production credentials in a codespace or its repository.
- Stop or delete unused codespaces according to your organization's policy.
- Check current Codespaces usage and billing limits before starting large or long-running environments.

## 6. Run checks and contribute from the environment

Once the project is running, use the repository's documented commands for tests, linting, and builds. For example, a Node.js project might document commands such as:

```bash
npm install
npm test
npm run lint
```

These are examples only. Use the package manager and scripts defined by the project, and do not assume every repository has all three commands.

Before committing, inspect the changed files and ensure that local environment files, generated artifacts, and secrets are not included:

```bash
git status
git diff --check
git diff
```

Create a feature branch, commit the focused change, and open a pull request following the project's contribution guide.

## 7. Troubleshooting

| Symptom | What to check |
| --- | --- |
| `Permission denied (publickey)` | Confirm that the public key is added to the correct account, the matching private key is available to your SSH agent, and the remote URL uses the expected SSH host. |
| `Repository not found` | Check the owner, repository name, host, and whether your account can access the repository. |
| Push is rejected | Fetch the latest branch state and follow the project's instructions before reconciling divergent commits. Avoid force-pushing to shared branches. |
| Port is already in use | Check which local process uses the port, or follow the project instructions to choose a different host port. |
| Container exits immediately | Inspect `docker compose ps` and `docker compose logs` for the actual startup error. |
| Environment variable is missing | Compare your local environment with `.env.example` and the project documentation. Do not guess secret values. |
| Dev Container build fails | Read the build log, verify the Dockerfile and Compose paths, and check that required images and packages are reachable. |
| Codespaces setup differs from local setup | Check whether the repository has a Dev Container configuration and whether its setup scripts are conditional on the environment. |

When asking for help, include the command you ran, the relevant error output, your operating system, and the Docker or VS Code version if relevant. Remove tokens, passwords, and private data before sharing logs.

## Further reading

- [Docker Docs: Docker Compose](https://docs.docker.com/compose/)
- [VS Code: Developing inside a Container](https://code.visualstudio.com/docs/devcontainers/containers)
- [VS Code: Dev Container specification](https://containers.dev/)
- [GitHub Docs: Introduction to dev containers](https://docs.github.com/en/codespaces/setting-up-your-project-for-codespaces/introduction-to-dev-containers)
- [GitHub Docs: Creating a codespace](https://docs.github.com/en/codespaces/developing-in-a-codespace/creating-a-codespace-for-a-repository)
