# Contributing

Thanks for helping improve `codex-imessage`.

## Before You Start

- Open an issue or start a discussion before large changes so the direction is clear.
- Keep changes focused. Small, reviewable pull requests are easier to merge.
- Do not include real Messages data, Codex transcripts, secrets, or machine-specific paths in commits.

## Local Setup

```bash
npm install
npm test
```

For manual runs, copy the example config and edit the local paths:

```bash
mkdir -p config
cp config/config.example.json config/config.json
node --import tsx src/index.ts --config config/config.json
```

## Pull Requests

- Add or update tests when behavior changes.
- Update `README.md` when setup, commands, or expected behavior changes.
- Keep documentation and examples aligned with the current command syntax.
- Confirm `npm test` passes before opening a pull request.

## Scope

Good contributions include:

- bug fixes
- test coverage improvements
- reliability and observability improvements
- documentation and onboarding improvements

Please avoid unrelated refactors in the same pull request unless they are needed to support the change.
