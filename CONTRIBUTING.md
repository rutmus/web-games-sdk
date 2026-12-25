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

## Example gallery

The [live gallery](https://rutmus.github.io/web-games-sdk/) uses the examples in this checkout. To preview all four at the root of a local HTTP server, run these commands after `npm ci`.

```sh
PAGES_BASE=/ npm run build:pages
python3 -m http.server 4318 --bind 127.0.0.1 --directory _site
```

Open [the local gallery](http://127.0.0.1:4318). The counter simulates the player and spectator using `memoryRooms()` in one tab. It needs no database or credentials. Both Starlight builds have their own manifest, icons and service worker scope.

For GitHub Pages, run `npm run build:pages` without the local override. The build recreates `_site/` for the repository path (`/web-games-sdk/` by default). CI checks the published paths, assets and manifest scopes. Generated files stay out of `main` and the npm package.

Maintainers publish from the root of the dedicated `gh-pages` branch. After an example or SDK change, build from the reviewed `main` commit, replace the generated site on that branch with the **contents** of `_site/` including `.nojekyll`, review the diff and push it. Check the Pages deployment in Actions and try each README link.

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

Discuss breaking changes in an issue first. Be respectful, review the work on its merits and give others enough context to reproduce results. Leave the package version unchanged for ordinary contributions. Merging a version bump into `main` [publishes both packages](docs/releases.md).

### Test upgrades

After building, `npm run check:upgrade` installs the previous stable SDK from
npm in a disposable directory with install scripts disabled. It writes saves
and preferences with that package and opens them with the candidate. Run
`npm run check` for the full suite including this check. Both pull request
CI and the publish workflow run it before shipping. The upgrade check needs
registry access. The existing offline package test is independent.
