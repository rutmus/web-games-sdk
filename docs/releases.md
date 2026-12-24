# Release checklist

Merging to `main` runs CI. Publishing to npm requires a separate approval. Version the public API using semantic versioning. While the project is below 1.0, describe breaking changes in the changelog and increment the minor version.

1. Confirm that the release account controls the npm scope, that the version is unused and that the repository metadata is correct.
2. Update the version in `package.json` and `package-lock.json` together. Update the changelog and any migration instructions. Review any dependency changes separately.
3. From a clean checkout of the reviewed commit, run the commands below. Investigate any unexpected file, URL, dependency, credential warning or failing test.

```sh
npm ci --ignore-scripts
npm run format:check
npm run check
npm audit
npm pack --dry-run
npm pack
```

4. Inspect the archive. It should contain the declared ESM entry points, types, classic browser scripts, CLI, public metadata, guides and MIT license. Keep local configuration, source maps and fixtures out of the archive. Try the tarball in a new project.
5. Use an authorized npm session or a configured [trusted publisher](https://docs.npmjs.com/trusted-publishers/). Keep credentials out of the repository and pull request workflows. For a stable release, [stage the inspected archive](https://docs.npmjs.com/cli/v11/commands/npm-stage/) using a CLI with `npm stage` support. Set `archive` to the filename printed by `npm pack`.

```sh
npm stage publish "$archive" --access public --tag latest --ignore-scripts
npm stage list @rutmus/web-games-sdk
```

6. Check the package, version and tag with `npm stage view <stage-id>`. Once the status is `staged`, use `npm stage download <stage-id>` in an empty directory and compare the downloaded archive to the inspected file. If they match, approve the release with `npm stage approve <stage-id>` or in **Staged Packages** on npm. Complete two-factor authentication on npm.
7. Verify `npm view @rutmus/web-games-sdk dist-tags.latest dist.integrity` against the release version and the archive's integrity. In a fresh project, run `npm install @rutmus/web-games-sdk` without registry credentials. Check the installed version, imports and CLI.
8. Tag the exact source commit and publish release notes with upgrade instructions. If a released package needs correction, prepare a new version.

## Short package name

`@rutmus/web-games-sdk` is the canonical package. The companion `web-games-sdk` provides short imports and a CLI. Its only runtime dependency is the exact matching SDK version. The two names have separate npm release histories and tags.

1. Run `npm run pack:companion` from the same checkout as the SDK. Inspect the printed archive. Expect forwarding modules, declarations, a CLI launcher, package metadata, README and license. `npm run check:package` tests both archives together offline.
2. Publish and verify the scoped package first. Compare `npm view @rutmus/web-games-sdk@<version> dist.integrity` with the inspected SDK archive. The companion must point to that exact version.
3. Repeat the staging, download comparison and approval steps above using the companion archive and `npm stage list web-games-sdk`. Each package requires its own approval.
4. In a fresh project run `npm install web-games-sdk`, then `npm ls web-games-sdk @rutmus/web-games-sdk`. Verify the two versions match and check the CLI and imports. If publication stops midway, complete only the missing package after checking what is already live.
