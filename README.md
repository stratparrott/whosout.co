# whosout.co

The Whosout website, served by GitHub Pages at https://whosout.co.

Plain static files, no build step: edit the HTML and push to `main`.

- `/` landing page, `/privacy/`, `/terms/`, `/support/`
- `/join/CODE` circle join links: there is no file at that path, so Pages serves `404.html`,
  which reads the code from the address and opens `parallel://join/CODE` in the app.
- `CNAME` holds the custom domain. Don't delete it.
- `assets/hoo*.svg` are drawn from `mobile/src/brand/hoo.ts` in the app repo.
- The "Join the beta" form on `/` posts to the app's Convex backend (`/beta-signup`, see
  `mobile/convex/betaSignups.ts` in the app repo). Signups land in the `betaSignups` table.
