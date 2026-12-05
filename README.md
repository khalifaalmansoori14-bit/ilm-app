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
