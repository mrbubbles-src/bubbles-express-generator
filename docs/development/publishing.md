# Publishing to npm

Merging to `main` runs the test workflow. Publishing `bubbles-express-generator` is a separate, manual step for an npm maintainer. The commands below use the public npm registry and a macOS or Linux shell.

## 1. Check the release commit

Start in a clean checkout of the generator. Check that the release PR has merged, the checks passed and the version in `package.json` is the one you intend to publish. For the 2.0 release, expect `2.0.0`.

```sh
git switch main
git pull --ff-only origin main
git status --short --branch
git log -1 --oneline
npm ci
node cli/index.js --version
npm run lint
npm test
```

Stop if the branch has local changes, is ahead of the release commit or any check fails. See [Testing](testing.md) for the packed starter and database checks.

Do not run `npm version` again for an already versioned release. The legacy `npm run patch` script changes the version and attempts to commit, push and publish. `npm run initialrelease` publishes immediately. Neither is a preview.

## 2. Verify the npm account

Use an account that can publish this package. If `npm whoami` reports that you are signed out or shows the wrong account, run `npm login --registry=https://registry.npmjs.org/` and complete the browser prompt. Then check again.

```sh
registry=https://registry.npmjs.org/
npm whoami --registry="$registry"
npm owner ls bubbles-express-generator --registry="$registry"
npm view bubbles-express-generator versions --json --registry="$registry"
```

If the target version already exists, stop. npm does not allow reusing a published name and version, even after unpublishing.

## 3. Pack and preview

Keep the same shell open for the remaining commands. Pack once so the preview and publication use identical bytes.

```sh
version=$(node -p "require('./package.json').version")
archive="./bubbles-express-generator-$version.tgz"
npm pack
npm publish "$archive" --dry-run --access public --tag latest --registry="$registry"
```

Check the name, version and file list. Expect `cli/`, `templates/` and the package metadata, README and license. Repository skills, demo media, test projects, credentials and local environment files must stay out. The dry run does not upload the archive or guarantee permission to publish.

## 4. Publish the stable release

Run this command once, only when ready to make the package public. The `latest` tag makes this version the default for new installs. Complete any sign-in or two-factor prompt from npm.

```sh
npm publish "$archive" --access public --tag latest --registry="$registry"
```

## 5. Verify what users receive

```sh
npm view "bubbles-express-generator@$version" version dist.integrity --prefer-online --registry="$registry"
npm view bubbles-express-generator dist-tags.latest --prefer-online --registry="$registry"
npx --yes --registry="$registry" "bubbles-express-generator@$version" --version
```

Confirm that both version checks and `latest` match the intended release. Compare `dist.integrity` with the integrity printed when packing. If publishing times out, check the registry before trying again.

See the npm references for [publishing](https://docs.npmjs.com/cli/commands/npm-publish/) and [login](https://docs.npmjs.com/cli/commands/npm-login/).
