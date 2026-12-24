# Publishing a release

**Merging a version bump into `main` publishes a release.** The [workflow](../.github/workflows/publish.yml) creates the GitHub tag and Release, publishes [@rutmus/web-games-sdk](https://www.npmjs.com/package/@rutmus/web-games-sdk), then publishes [web-games-sdk](https://www.npmjs.com/package/web-games-sdk) with an exact dependency on the same version.

## Release steps

1. On a branch, run `npm version patch --no-git-tag-version` or specify a new version, such as `npm version 1.2.3 --no-git-tag-version`. Commit both `package.json` and `package-lock.json`. While the SDK is below 1.0, increment the minor version for breaking changes and document upgrade steps.
2. Add a `## 1.2.3` section to [CHANGELOG.md](../CHANGELOG.md) for the new version. A date can follow the version. GitHub generates the notes if this section is missing.
3. Review the PR and wait for CI on Node 22 and 24. Merge into `main` when ready to publish. Watch [Publish both npm packages](https://github.com/rutmus/web-games-sdk/actions/workflows/publish.yml). No separate release click or npm approval is needed.

The workflow checks the version against the previous commit on `main`, verifies the lockfile and looks up the merged PR for the pushed commit. Ordinary merges, direct pushes and tags alone do not publish. A lower version or inconsistent lockfile fails the release checks. Use a preview version such as `1.2.3-beta.1` for a GitHub pre-release and the npm `next` tag. A stable version updates `latest`.

The build job runs the formatting, test, example, package and credential checks. It installs both archives together offline and checks their exports, declarations and CLI. Only the GitHub Release job can write repository contents. It creates `v1.2.3` at the tested commit and verifies the tag before continuing in the same run. Only the npm publish job has OIDC permission. It publishes the tested files with provenance and checks each npm integrity value and distribution tag.

## Manual fallback

For a release outside the merge flow, publish a [GitHub Release](https://github.com/rutmus/web-games-sdk/releases/new) from a reviewed commit with a new tag such as `v1.2.3`. The same workflow takes the version from the tag and applies it in the build checkout. A preview suffix or the GitHub pre-release flag selects `next`. Drafts do not publish. Avoid starting a manual release while a version bump is running.

## Recovering a failed release

Check the failed step and the version on npm. The registry cannot publish both names atomically. If the SDK succeeded but the companion failed, re-run the failed job from the original release run. The job checks both names before publishing, skips identical versions and stops on different content for the same version. It also stops before moving `latest` backwards. The build artifacts are retained for seven days. If necessary, re-run the full workflow for the same tag. Never replace a published version. Fix the cause and choose a new version when the contents must change.

To verify the stable release independently in a clean project, run

```sh
npm view @rutmus/web-games-sdk dist-tags.latest dist.integrity
npm view web-games-sdk dist-tags.latest dependencies dist.integrity
npm install web-games-sdk
npm ls web-games-sdk @rutmus/web-games-sdk
```

## Maintainer setup

Both npm packages must independently trust GitHub Actions for `rutmus/web-games-sdk`, workflow filename `publish.yml`, with direct `npm publish` permission. No npm token or GitHub environment is required. Follow [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/) when moving the repository or changing the workflow filename. A new trust relationship expires unless it completes its first publish within two days. Restrict who can merge to `main`, publish GitHub Releases and modify the workflow.

For a local rehearsal, run the following commands in a clean checkout. Inspect the two resulting files locally. These commands do not publish.

```sh
npm ci --ignore-scripts
npm run format:check
RELEASE_OUTPUT_DIR=../release-artifacts npm run check
```
