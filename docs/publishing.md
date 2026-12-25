# Publishing to npm

For the people who own VB Scoot. Two packages belong together and always have the same version: `vb-scoot`, and `create-vb-scoot`, which is what `npm create vb-scoot` runs.

## The first time, by hand

1. Make an account at https://www.npmjs.com/signup and turn on two-step sign-in.
2. In this folder: `npm login`
3. `npm publish`
4. `cd create`, then `npm publish`
5. Try it in an empty folder: `npm create vb-scoot my-site`

Order matters: the starter downloads `vb-scoot`, so that one goes first.

## After that, by itself

On npmjs.com, open each package, then Settings, Trusted publishing, GitHub Actions. Fill in `V-and-Bruno`, `vb-scoot` and `publish.yml`. From then on, publishing a release on GitHub publishes both packages.

## Versions

[Semver](https://semver.org). Before 1.0.0: the middle number for something new or something that changes how people work, the last one for repairs. Change it in `package.json`, `package-lock.json` and `create/package.json`, and write what changed in `CHANGELOG.md`. A test fails when they differ.
