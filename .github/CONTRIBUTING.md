# Contributing to AntTorrent

AntTorrent is at an early stage, so please open an issue before starting
anything large. Bug reports and ideas are welcome.

- Setup is in the [README](../README.md#building-from-source).
- [docs/SPECIFICATION.md](../docs/SPECIFICATION.md) is the source of truth for
  the design, and [docs/PROGRESS.md](../docs/PROGRESS.md) says what is being
  worked on.
- Branch from `main`, keep each pull request to one topic, and run `npm test`
  and `npm run build` first.
- Changes to publishing must also pass the local test-network suite, described
  at the top of `scripts/devnet-publish-suite.mjs`. It uses test money only.

Contributions are accepted under the project's licence, GPL-3.0.
