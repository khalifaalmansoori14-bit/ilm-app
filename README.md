# Ilm: the downloadable app

Three parts, one codebase:

| Part | Folder | What it is |
|---|---|---|
| Website + server | `server/` | The Ilm app as a website anyone can open and "Add to Home Screen". It also holds the AI key and talks to Claude, so the key is never inside the phone app. |
| Phone app | `mobile/` | iPhone + Android app (Expo). Native icon, splash, daily 7 PM reminder, read-aloud voice, offline screen. It shows the Ilm app from the server. |
| Tools | `tools/` | `build-web.py` turns the Claude prototype into the standalone app (adds real Wikipedia photos, phone layout, install support). `icons.py` makes the icons. |

## New in the standalone version
- Real photos from Wikipedia / Wikimedia Commons (free-licence images only) on the "What is it?" card and round portraits in "Who's who".
- Works outside Claude: lessons come from your own server.
- Installable website (PWA) and native phone app.
- Daily limits so one person can't run up your AI bill (30 AI calls per phone per day, 3,000 per day in total; change in `render.yaml`).

## Habit and subscription features (Dec 2026)
- **3-tap onboarding**: goal, favourite fields, days per week. Every lesson is then shaped around the goal.
- **Daily review**: 1-minute spaced-repetition quiz on past lessons (1, 3, 7, 16, 35 days). Counts for the streak.
- **Weekly goal + streak shields**: a shield covers a missed day (Free: 1 a month, Plus: 2 a week).
- **Share card**: a 1080x1350 "Today I learned" image after each lesson.
- **Paywall**: yearly first, 7-day free Plus trial (Stripe, `ILM_TRIAL_DAYS`), shown once after the 2nd finished lesson.
- **Would-pay counter**: while payments are off, "Try 7 days free" taps are counted at `/v1/stats` (no personal data; resets on restart).

The app's source is `prototype/index.html` (the Claude version). Rebuild the website after changing it:
`python3 tools/build-web.py prototype/index.html server/public/index.html tools/platform.js`

## Steps (who does what)

1. **AI key** (you): create an account at console.anthropic.com, add billing, create an API key. Never paste it in chat.
2. **Put the code on GitHub** (Claude can do this if you connect GitHub).
3. **Host the server** (you, ~10 min, free to start): render.com → New → Blueprint → pick the repo → paste the API key when asked. You get a link like `https://ilm.onrender.com`. That link already works on any phone.
4. **Point the phone app at it**: set `extra.ilmUrl` in `mobile/app.json` to that link.
5. **Android test app** (free): create an Expo account, then `cd mobile && npx eas-cli build -p android --profile preview` gives an APK link testers can install.
6. **Stores** (paid, needs your ID): Google Play $25 once; Apple Developer $99/year. Then `npx eas-cli build --profile production` and `npx eas-cli submit`.

## Run it on a computer
```
cd server && npm install && ANTHROPIC_API_KEY=... npm start   # http://localhost:8787
cd mobile && npm install && npx expo start                   # scan the QR with Expo Go
```

## Guesses to check
- App ID `ae.ilm.app` (change in `mobile/app.json` before the first store upload; it can't change later).
- Model `claude-opus-5-5` at low effort. Cheaper option: set `ILM_MODEL=claude-haiku-5-5` (about 40x cheaper per lesson; test quality first).
- Usage counters reset when the server restarts. Fine for testing; add a database before a big launch.
- Apple sometimes rejects apps that are "just a website". The native reminder and voice help; adding accounts and in-app purchases later helps more.

## Accounts and subscriptions
Everything below is optional. Until it is set up, everyone is a guest (8 AI uses a day per phone) and "Upgrade" says payments open soon.

| Plan | Price (guess) | Daily AI uses | Extras |
|---|---|---|---|
| Guest / Free | AED 0 | 8 / 10 | 1 business plan and 1 role path a day |
| Plus | AED 25/mo, 199/yr | 100 | unlimited role paths |
| Founder | AED 79/mo, 699/yr | 250 | unlimited business plans |

**Sign-in (Supabase, free):** create a project at supabase.com, run `server/setup.sql` in the SQL Editor, and in Authentication → Email templates add `{{ .Token }}` to the Magic Link email so people get a 6-digit code. Then set on Render: `SUPABASE_URL`, `SUPABASE_ANON_KEY` (public) and `SUPABASE_SERVICE_KEY` (secret).

**Payments (Stripe, needs a UAE trade licence):** create 4 recurring prices (Plus/Founder, monthly/yearly, AED), then set on Render: `STRIPE_SECRET_KEY`, `STRIPE_PRICE_PLUS_MONTH`, `STRIPE_PRICE_PLUS_YEAR`, `STRIPE_PRICE_FOUNDER_MONTH`, `STRIPE_PRICE_FOUNDER_YEAR`, and a webhook to `https://<your-site>/v1/stripe-webhook` (events: checkout.session.completed, customer.subscription.updated, customer.subscription.deleted) with its `STRIPE_WEBHOOK_SECRET`.

**Payments without a trade licence (Polar):** Polar is a merchant of record: it sells Ilm on your behalf and pays you out, so you can start before you have a licence. If Polar is set up, it is used instead of Stripe.
1. Sign up at polar.sh as an individual and finish identity and payout setup (UAE bank account).
2. Create 4 subscription products in AED: Plus monthly (25) with a 7-day trial, Plus yearly (199) with a 7-day trial, Founder monthly (79), Founder yearly (699).
3. Settings → Webhooks → add `https://<your-site>/v1/polar-webhook`, format Raw, events `subscription.*`. Copy the secret.
4. Settings → create an Organization Access Token.
5. On Render set: `POLAR_ACCESS_TOKEN`, `POLAR_WEBHOOK_SECRET`, `POLAR_PLUS_MONTH`, `POLAR_PLUS_YEAR`, `POLAR_FOUNDER_MONTH`, `POLAR_FOUNDER_YEAR` (product IDs). To test first, use sandbox.polar.sh and add `POLAR_SANDBOX=1`.

**Business details (needed before taking money):** set `ILM_COMPANY` (the name on your trade licence), `ILM_SUPPORT_EMAIL` and `PUBLIC_URL` (e.g. `https://ilm.ae`) on Render. They appear in the Terms (`/terms`) and Privacy (`/privacy`) pages, which Stripe checks.

**Check what is switched on:** open `/v1/ready` on your site. Every line should say `true` before launch.

**Account deletion:** signed-in users can delete their account from Account. This cancels their Stripe subscription and removes their Supabase user.

**App stores:** Apple and Google require their own in-app purchase system for digital subscriptions bought inside a phone app. The website subscriptions work now; the store apps will need in-app purchases (e.g. RevenueCat) before launch.

## App Store and Google Play subscriptions (RevenueCat)

Inside the phone app, Apple and Google require their own payment system, so
the app sells Plus and Founder through RevenueCat (free until $2.5k/month revenue).
The website keeps using Polar or Stripe. Both set the same `plan` in Supabase.

1. Apple Developer ($99/yr) and Google Play Console ($25 once). Create the app
   with bundle id / package `ae.ilm.app`.
2. In App Store Connect and Play Console, create 4 subscriptions:
   `ilm_plus_month`, `ilm_plus_year`, `ilm_founder_month`, `ilm_founder_year`
   (AED 25 / 199 / 79 / 699). Add a 7-day free trial to Plus.
3. RevenueCat: new project, add both apps, import the products.
   Entitlements: `plus` and `founder`. Offerings: `plus` and `founder`, each with
   a Monthly and an Annual package.
4. Put the two **public** SDK keys in `mobile/app.json` → `extra.revenuecatIos`
   and `extra.revenuecatAndroid` (public keys are safe in the app).
5. RevenueCat → Integrations → Webhooks: URL
   `https://<your site>/v1/revenuecat-webhook`, Authorization header = a long
   random secret. Put the same secret on Render as `REVENUECAT_WEBHOOK_AUTH`.
   `/v1/ready` shows `storeSubscriptions: true` when it is on.
6. `cd mobile && npx eas build --profile production --platform all`, then
   `npx eas submit`. Store purchases need a real build (not Expo Go).

The app logs in to RevenueCat with the Supabase user id, so users must sign in
before buying. Plans sheet in the app shows "Restore purchases" (Apple rule) and
"Manage subscription" opens the store's own page.

## School mode

School tab: the student types a grade and picks a curriculum (UAE Ministry, British, American, CBSE, IB).
- Subject lists per grade are fixed in `subjectsOf()` in `prototype/index.html`. Update them there when the Ministry changes its study plan.
- Units and topics are written by the AI in one request per grade (`syllabusPrompt`), then saved on the device. The server also reuses the same answer for every student in that grade until it restarts.
- Open from Grade 8 (Year 9 in British schools), about age 13+. `minGrade()` sets this. Build a verified parent-consent step before lowering it.
- They are an outline, not the official syllabus. The app says so, and students can add any topic from their own book.
