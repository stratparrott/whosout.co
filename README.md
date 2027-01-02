# whosout.co

The Whosout website, served by GitHub Pages at https://whosout.co.

Plain static files, no build step: edit the HTML and push to `main`.

- `/` landing page, `/privacy/`, `/terms/`, `/support/`
- `/delete-account/` deletes an account without the app: email, code, type DELETE, gone 7 days later (`delete.js`, talks to convex/accountDeletion.ts in whosout_app). Google Play links to it, so keep the address.
- `/event/?e=ID` the links the app texts: opens that event in the app, or goes to get the app
- `/.well-known/apple-app-site-association` tells iPhones which links open the app itself. Used by app builds that list
  whosout.co under associated domains (the first store build after 1.2.0)
- `/join/CODE` circle join links: there is no file at that path, so Pages serves `404.html`,
  which reads the code from the address and opens `parallel://join/CODE` in the app.
- `CNAME` holds the custom domain. Don't delete it.
- **Brand** (December 2026 look): Winky Sans 800 for headlines, buttons and names, Onest for reading text, both
  self-hosted in `assets/fonts/`. The wordmark is always the drawn artwork in `assets/brand/` (`wordmark.svg` on
  light, `wordmark-on-dark.svg` on dark), at least 120px wide, never typed. `assets/hoo*.svg` is the hybrid Hoo;
  don't recolor it. Places are round (no map pins), and we use the icons in `assets/icons/` instead of emoji.
  `assets/pictures/` holds the 50 family pictures; the portal's `PICTURES` map turns the emoji the app stores into
  one. Sources and the full rules live in the Whosout design system.
- `assets/email/` holds the pictures in the emails the app's backend sends (`mobile/convex/lib/email.ts`). Emails
  already in people's inboxes load them from here, so never replace, rename or delete one: add a new file name instead.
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
- `/business/` is the sales page for businesses ("Whosout for businesses"): why claim your place, a
  standard vs claimed Ping comparison, pricing, and the self-serve signup form (`business/business.js`;
  old `#claim` and `?invite=` links are forwarded). Prices on it are placeholders until set, and must match
  `PLANS` in `mobile/convex/partnerBilling.ts` and the Stripe Prices.
- `/holiday/` is the holiday offer for businesses (six months free, Dec 19, 2026 through Jan 15, 2027): a landing page with the
  promo video, a countdown to the end of January 15 (Central), and the same signup form as `/business/`
  (it loads `business/business.js`, which sends `offer: 'holiday-2026'` when the required terms box is ticked).
  `/business/` shows the offer and takes it at signup too, until it ends. The end date is in `assets/business-offer.js`
  and must match `holidayOffer.ts`; preview the pages after it with `?at=2027-01-16T12:00`.
  After the deadline `/holiday/` says the offer has ended and points to `/business/`. Offer terms: `/holiday/terms/`. The
  six free months start when Whosout verifies the business, need no card and don't renew (`mobile/convex/lib/holidayOffer.ts`).
- `/plans/` compares Free and Whosout Plus (Plus shows as coming soon, $5.99 a month per family). The homepage
  links to it from the header ("Plans"), a short card above the download section, and the footer. Keep it in step
  with the Plus screen in the app and with `/pta/`.
- `/pta/` is the sales page for schools, PTAs, PTOs and booster clubs ("Whosout for Schools"): class circles,
  room parents, the QR kit, sponsored Plus, privacy promises and pricing ($299 a school year under 300 families,
  $750 at 300 or more). Its price buttons go to the schools portal at
  `/schools/portal/?size=small|large#signup`, which remembers the size for the Plan tab. `/PTA` is sent
  to `/pta/` by `404.html`, and `/schools/` redirects to `/pta/`.
- `/business/portal/` is the business portal: owners and editors sign in with an emailed code to edit
  their listing, events, team and brand; owners also get Billing (Stripe Checkout and Customer Portal). It
  calls the app's Convex backend (`mobile/convex/partnerPortal.ts` and `partnerBilling.ts` in whosout_app;
  "partner" is only the code's name) over Convex's HTTP API; the deployment URL is at the top of
  `business/portal/portal.js` and `business/business.js`. `/business/terms/` is the listing terms; if you
  change them, bump `TERMS_VERSION` in `mobile/convex/lib/partnerAccess.ts` so everyone accepts again.
  Bundled logos for the preview live in `business/logos/`.
- `/schools/portal/` is Whosout for schools: PTO/PTA teams and school staff sign up, add class circles,
  invite room parents and print class flyers (QR via the vendored `schools/portal/qrcode.js`, MIT,
  qrcode-generator 1.4.4); the team only sees totals. Room parents sign in there to let families into
  their class. Whosout admins verify or pause schools, add one themselves and invite its owner, and set how long it's free.
  Owners pay for a school year on the Plan tab, through Stripe Checkout or an invoice (`mobile/convex/schoolBilling.ts`).
  `/schools/portal/?demo=1` is a sample of the same page with a pretend backend (`schools/portal/demo.js`): nothing is
  sent or saved. Change it when the portal's answers change. It calls `mobile/convex/schools.ts` in whosout_app
  over Convex's HTTP API and shares the business portal's emailed-code sign-in. `/schools/terms/` is its
  terms; if you change them, bump `SCHOOL_TERMS_VERSION` in `mobile/convex/schools.ts`. The schools
  marketing page is `/pta/`.
- **Seasonal looks** switch on and off by themselves on the visitor's clock. The dates are in `assets/season.js` and
  must match `mobile/src/lib/season.ts` in the app repo. Portals, privacy and terms pages don't load them.
  - Winter holidays, Dec 20 through Dec 29, 2026 (`assets/winter.css`, `assets/*-winter.svg`): snow colors, lights
    along the top, Hoo in a hat, a snowy homepage map and a snowy street above the footer.
  - New Year's, Dec 30, 2026 through Jan 2, 2027 (`assets/new-year.css`, `assets/*new-year*.svg`): paper flags, Hoo in a
    party hat and a town at night. On the homepage `assets/new-year.js` runs a ball drop from 11 AM to noon on Dec 31,
    then fireworks.
  - Preview any moment by adding it to an address: `?at=2026-12-31T11:59:45`.
  - On the homepage, `.wx` marks winter-only art, `.ny` New Year's art and `.nx` the usual art.
