# Bubbles' Express Generator documentation

Start with the [repository README](../README.md) for installation and examples. Choose a standard starter for an API with logging, request limits and tests. Choose a learning project to practice a single Express concept.

## Using the generator

- [Learning mode](guides/learning.md) helps you pick a starting point for a lesson and try the generated API.
- [Using and sharing custom templates](guides/custom-templates.md) covers local folders, GitHub, private access, user-managed registries and how to review third-party code before use.
- [Custom template format](contracts/custom-templates.md) describes the version 1 manifests, automated checks, limits and troubleshooting. Try the [local example](examples/starters).
- [CLI behavior](contracts/cli-behavior.md) covers prompts, defaults, Node.js versions, installation and existing directories.
- [Standard servers](contracts/templates.md) describes the HTTP API, user accounts, logging and Docker options.
- [Configuration](contracts/configuration.md) lists environment variables and deployment settings.

## Working on the generator

1. [Architecture](architecture/generator.md) traces a command from argument parsing to files on disk.
2. [Dependencies](development/dependencies.md) explains the package fragments and version choices.
3. [Testing](development/testing.md) covers fast checks, packed starters and disposable databases.
4. [Contributing](development/contributing.md) describes local conventions and repository skills.
5. [Publishing to npm](development/publishing.md) explains how to check a release archive and publish it from `main`.
