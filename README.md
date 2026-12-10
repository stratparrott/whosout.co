# whosout.co

The Whosout website, served by GitHub Pages at https://whosout.co.

Plain static files, no build step: edit the HTML and push to `main`.

- `/` landing page, `/privacy/`, `/terms/`, `/support/`
- `/join/CODE` circle join links: there is no file at that path, so Pages serves `404.html`,
  which reads the code from the address and opens `parallel://join/CODE` in the app.
- `CNAME` holds the custom domain. Don't delete it.
- `assets/hoo*.svg` are drawn from `mobile/src/brand/hoo.ts` in the app repo.
- The iOS app is live: https://apps.apple.com/us/app/whosout-co/id6840172191. The landing page
  uses a self-hosted "Download on the App Store" badge, `assets/app-store-badge.svg` (Apple's
  hotlinked badge didn't load). To swap in Apple's exact artwork, download the black badge SVG
  from https://developer.apple.com/app-store/marketing/guidelines/ and save it over that file. `?ref=X` on the page is passed to the
  App Store link as `ct=X`; set `pt` in the script to your App Store Connect provider token to
  see those campaigns in App Analytics.
- "Get notified" (`#notify`) is now the Android launch list. It posts to `/launch-signup` on the
  app's Convex backend (`launchSignups` table) with a source ending `#notify-android`.
- The old "Join the beta" form is gone; `#join` links (posters, Instagram bio) now land on the
  download section. Past signups stay in the `betaSignups` table.
