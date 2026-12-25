# Releasing

Releases use semantic-release with npm trusted publishing (OIDC) via GitHub Actions (`.github/workflows/release.yml`). Do not publish manually.

## First-publish setup (do these 3 steps once)

1. Publish the first version by hand from a machine logged in as the npm owner:
   `npm publish --access public` (from a clean checkout on `main`).
2. On npmjs.com, open the `cse-compat` package page, go to Settings > Trusted Publishers, and add GitHub Actions for this repository (`lewisdonovan/cse-compat`), workflow `release.yml`, environment empty.
3. Push a `feat:` commit to `main`. The Release workflow then publishes, tags, and creates the GitHub release automatically.

After step 2, `NODE_AUTH_TOKEN` is intentionally empty: npm authenticates with the OIDC token. Never add an `NPM_TOKEN` secret.
