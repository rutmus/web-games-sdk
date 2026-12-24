# Release checklist

A merge runs checks. It does not publish an npm package. Version the public API using semantic versioning. While the project is below 1.0, describe breaking changes in the changelog and increment the minor version.

1. Confirm that the release account controls the npm scope, that the version is unused and that the repository metadata is correct.
2. Update the version in `package.json` and `package-lock.json` together. Update the changelog, the local installation example and any migration instructions. Review any dependency changes separately.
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
5. Only for an approved release, use an authorized npm session or a configured [trusted publisher](https://docs.npmjs.com/trusted-publishers/). Publish the inspected archive with public access. Never commit registry credentials or place them in pull request workflows.
6. Verify a fresh installation from the registry, including the CLI. Tag the exact source commit and publish release notes with upgrade instructions. If a released package needs correction, prepare a new version.
