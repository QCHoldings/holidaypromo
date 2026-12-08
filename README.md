# LendNation Holiday Gift

"Unwrap your gift from LendNation!" — a one-page holiday promo sent to customers by text message.

**Flow:** top nav (Apply Online · LendNation logo · Find a Store) and "Happy Holidays" animate in → sparks spiral together and a 3D present (three.js) wraps itself: box spins up, ribbon wraps, lid drops on, bow pops open → tap to unwrap: the bow and lid fly off, light and confetti burst out → coupon with **Copy coupon** and **Apply now**.

Add `?debug` to the URL to expose `window.__gift` (e.g. `__gift.freezeAt(1.6)` freezes the entrance at 1.6 s) for reviewing frames.

- Offer: up to $50 off the interest/fee/finance charge on one loan payment
- Code: `DEC50FBDM26`, expires 12/31/2026 (after that the page shows the offer as expired)
- Eligible states (listed in the fine print): AL, ID, KS, LA, MS, MO, NV, OK, TN, TX, UT, WI.
- Disclosures: the bottom of the coupon shows the Customer Notice (same for every state, in `public/index.html`), then an "Offer terms for [Select state]" picker with that state's disclosures. TX, TN, OK, NV, KS and ID have their own text; every other state, and "Select state", gets the generic text. Edit the wording in `public/disclosures.js`.
- Per-state links: add `?state=TX` (any of the 12 codes) to the SMS link and that state's terms show automatically; visitors can still switch with the picker.
- Styled with the LendNation design system, Brand Safe look: navy ground, white ALL CAPS Inter Extra Bold headlines, green emphasis, official white logo.

## Project layout

```
public/            everything that gets deployed
  index.html
  styles.css
  app.js           campaign settings at the top (code, expiry, Apply URL, UTM tags) + intro timing
  gift3d.js        the 3D present: model, lighting, drop / idle / unwrap animation
  vendor/three/    three.js 0.170.0 (MIT), served locally so there's no CDN dependency
  assets/          LendNation logo (from the design system, unmodified)
  fonts/           Inter 400/500/600/800 (from the design system)
wrangler.jsonc     Cloudflare Worker (static assets) config
dev-server.mjs     zero-dependency local preview server
```

## Run locally

```
node dev-server.mjs
```

Then open http://localhost:8787. Or, to run it through Cloudflare's own runtime: `npm install` then `npm run dev`.

Phones that can't run WebGL get a plain "Unwrap your gift" button instead, and phones set to reduce motion skip the sleigh and the big animations.

## Deploy to Cloudflare

1. Push this folder to GitHub.
2. `npm install`, then `npx wrangler login` and `npm run deploy` — or connect the repo in the Cloudflare dashboard (Workers & Pages → Create → Import a repository) with deploy command `npx wrangler deploy`.
3. For the subdomain, uncomment the `routes` entry in `wrangler.jsonc` with your hostname (e.g. `gift.lendnation.com`), or add a Custom Domain on the Worker in the dashboard.

## Before sending

- Have compliance review the fine print in `public/index.html`.
- Optional: add an `og:image` (a 1200×630 preview image) so the text-message link shows a picture.
