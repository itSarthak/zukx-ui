# ZUKX frontend

Use Node.js from `.nvmrc` and Python 3 for the pre-commit hook.
Install locked dependencies with `npm ci`. Enable the tracked hook
with `git config core.hooksPath .githooks`.

Copy `.env.example` to `.env.local`. Use separate random keys for the browser
session and service assertion, and use the same service key in the backend.
In the planning workspace, run `node scripts/sync-design-tokens.mjs` after
changing the canonical stylesheet. The standalone checkout ships that copy.

Run `npm run dev -- --hostname localhost --port 3000` for development.
Use `npm run lint`, `npm run format:check`, and `npm test` for the same
checks as GitHub Actions. Component tests can opt into jsdom through
Vitest's environment directive. Use `npm run build` for a production
build or `docker build -t zukx-frontend .` for the standalone image.

Commit verified increments locally. Add the owner-supplied remote URL
when available and push only when requested. If hosted on GitHub, use
standard Linux CI runners within the owner's included allowance. Run the
same checks locally when hosted capacity is unavailable. Set paid overage to
zero before enabling hosted runs.
