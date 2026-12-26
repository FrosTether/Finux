# frosted.finux.tech

Deacon's site. Put the site's files here (exported from the frosted.grok.me Grok project).

- Plain static site: `index.html` and assets go directly in this folder.
- Vite/React project: keep `package.json` here; the workflow runs `npm ci && npm run build` and deploys `dist/`.

Deploy: Actions → "Deploy Deacon's site to frosted.finux.tech" → Run workflow.
First time only: in Cloudflare → Workers & Pages → the `frosted-finux` project → Custom domains → add `frosted.finux.tech`.
Do not change the existing finux.tech, get.finux.tech or qoin.finux.tech records.
