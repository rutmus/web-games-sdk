# Publishing a release

Publish a [GitHub Release](https://github.com/rutmus/web-games-sdk/releases/new) from the reviewed commit on `main`. The [publish workflow](../.github/workflows/publish.yml) builds and publishes [@rutmus/web-games-sdk](https://www.npmjs.com/package/@rutmus/web-games-sdk) first and then [web-games-sdk](https://www.npmjs.com/package/web-games-sdk). The companion requires that exact SDK version. Publishing a release is the approval. A branch push, a tag alone or a draft does not publish anything.

## Release steps

1. Review the diff and changelog. Wait for CI on Node 22 and 24. Pick a new semantic version. While the SDK is below 1.0, increment the minor version for breaking changes and document upgrade steps.
2. Select **Draft a new release** in GitHub, create the tag on the reviewed commit, write the release notes and select **Publish release**. Use a new tag such as `v1.2.3` or `1.2.3`. The tag determines both npm versions. The workflow sets the version in the runner's checkout without committing to the repository.
3. Watch [Publish both npm packages](https://github.com/rutmus/web-games-sdk/actions/workflows/publish.yml). A stable release updates `latest`. For a preview, use a tag such as `v1.2.3-beta.1` and mark it as a pre-release. Either a pre-release suffix or the GitHub pre-release flag routes the build to `next`. To promote a preview, publish a new stable version.

The build job runs the formatting, test, example, package and credential checks. It installs both tarballs together offline and checks their exports, declarations and CLI. Only the publish job has OIDC permission. It publishes the tested files with provenance and verifies each npm integrity value and distribution tag.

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

Both npm packages must independently trust GitHub Actions for `rutmus/web-games-sdk`, workflow filename `publish.yml`, with direct `npm publish` permission. No npm token or GitHub environment is required. Follow [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/) when moving the repository or changing the workflow filename. A new trust relationship expires unless it completes its first publish within two days. Restrict who can publish GitHub Releases and modify the workflow.

For a local rehearsal, run the following commands in a clean checkout. Inspect the two resulting files locally. These commands do not publish.

```sh
npm ci --ignore-scripts
npm run format:check
RELEASE_OUTPUT_DIR=../release-artifacts npm run check
```
