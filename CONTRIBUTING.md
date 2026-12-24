# Contributing to Web Games SDK

Small, reproducible examples make fixes easier to review. Please use fictional data throughout issues, tests, screenshots and pull requests. Follow [Security](SECURITY.md) for sensitive reports.

## Local setup

Use Node.js 22.13+ and npm. A clean checkout needs no credentials or running backend.

```sh
npm ci
npm run check
npm run format:check
```

Run `npm run hello`, `npm run demo` or `npm run demo -- --react` and open [localhost](http://127.0.0.1:4318). The demos use the same port. Stop one before starting the other.

Use `npm test` for the test suite or `npm run coverage` to include per-module line, branch and function coverage. CI runs the latter through `npm run check`. The report covers the compiled ESM modules under `dist`. It excludes duplicate browser bundles, build scripts, examples and test code. Tests still exercise the browser bundle and playable example directly.

## Where changes belong

| Directory  | Contents                                                  |
| ---------- | --------------------------------------------------------- |
| `src`      | TypeScript runtime, optional adapters and generators      |
| `scripts`  | Build, CLI, example server and distribution checks        |
| `tests`    | Node tests with simulated DOM, Fetch and in-memory SQLite |
| `examples` | Framework-free, React and server integrations             |
| `docs`     | Configuration, request flows and deployment guides        |

Keep the core free of runtime dependencies and avoid browser side effects during import. Pass game-specific values through options. Add adapters through separate entry points. Retain public API types and document changes to saves, install scope, network requests and consent.

## Submitting a change

1. Work on a branch and add a focused test that captures the behavior.
2. Update the relevant example or guide. For UI changes, try keyboard navigation, touch input and short landscape screens.
3. Run the checks above. To apply automatic formatting, use `npx prettier --write src scripts tests examples docs "*.md"`.
4. Review `git diff` and `npm pack --dry-run`. Exclude credentials, local paths, private endpoints, customer assets and generated output. The scanner catches common patterns only.
5. Open a pull request describing the change and how to reproduce it. Contributions use the project's MIT license.

Discuss breaking changes in an issue first. Be respectful, review the work on its merits and give others enough context to reproduce results. See [release checks](docs/releases.md) for maintainer steps.
