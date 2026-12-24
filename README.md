# Howling

**Howling** is a mobile-first **One Night Ultimate Werewolf** web game for **3–15 players**, built for passing an evening around a table with friends on their phones — in **English (`EN`)** and **Vietnamese (`VI`)**.

No accounts, no app store downloads, and no moderator sitting out: the server runs the Night phase timer, keeps each player's secret role private, and recaps every overnight swap when the vote finishes.

---

## 1. Play at Home on Wi-Fi (Mac + Friends' Phones)

Everyone just needs to be on the **same Wi-Fi network**.

Open Terminal in this folder and run these two commands:

```bash
npm run build
npm start
```

> **Don't have Node.js installed globally?** If this folder includes a local Node runtime under `.tools/node/bin`, run this once in your Terminal window first:
>
> ```bash
> export PATH="$PWD/.tools/node/bin:$PATH"
> ```
>
> *(If you downloaded a fresh copy without `node_modules/`, run `npm install` once before `npm run build`.)*

When the server starts, it prints your ready-to-share Wi-Fi address straight into Terminal:

```text
Howling server listening on http://0.0.0.0:3001
  Local:   http://localhost:3001
  Wi-Fi:   http://192.168.1.42:3001
```

### Getting everyone into the room
1. Open the **`Wi-Fi:`** URL (for example `http://192.168.1.42:3001`) on your phone in Safari or Chrome and tap **Create room**.
2. Tap **Share invite** to copy a direct link (it auto-fills the 4-letter room code on friends' phones), or just read the 4-letter code aloud.
3. Have friends open that same **`Wi-Fi:`** link (or the **Share invite** URL) on their phones, tap **Join room**, enter the 4-letter code (if not using the invite link) and a nickname, pick an avatar, and tap **I'm ready**.
4. Tap **Edit roles** if you want to customise the deck (`players + 3` cards total — 3 go in the centre), then tap **Start game**.

> **Troubleshooting Wi-Fi on macOS:** If friends can't reach the `Wi-Fi:` link, check if macOS asks to allow incoming connections for `node` / `tsx`, or briefly check **System Settings → Network → Firewall**. Also double-check you aren't on a guest Wi-Fi network that isolates devices from each other.

---

## 2. Host Online for Free (Render / Railway / Fly.io)

Howling runs as a **single Node.js service** — Express serves both the built frontend (`client/dist/`) and the real-time Socket.IO WebSockets on the same port (`PORT`, defaulting to `3001`), with a `/health` check endpoint.

Use these exact settings on any Node host:

| Setting | Value |
| --- | --- |
| **Build command** | `npm install && npm run build` |
| **Start command** | `npm start` |
| **Health check path** | `/health` *(optional)* |

### Option A: Render (Free Web Service)
1. Push this repository to GitHub (or GitLab).
2. In [Render](https://render.com), choose **New → Web Service** and connect your repo.
3. Select **Node** as the environment and **Free** as the instance type.
4. Set **Build Command** to `npm install && npm run build` and **Start Command** to `npm start`.
5. Click **Create Web Service** and share the `https://<your-app>.onrender.com` link with friends.

> *Note:* Render's free tier spins down after 15 minutes with no traffic, so the first page load after a break can take ~30–60 seconds to wake up. Once someone is connected in a room, the round runs smoothly.

### Option B: Railway
1. Push this repository to GitHub.
2. In [Railway](https://railway.com), choose **New Project → Deploy from GitHub repo**.
3. Set **Build Command** to `npm install && npm run build` and **Start Command** to `npm start` (or leave Railway's detected Node scripts if they match).
4. Generate a public domain under **Settings → Networking** and share the URL.

### Option C: Fly.io
1. Install the Fly CLI (`brew install flyctl`) and sign in (`fly auth login`).
2. Run `fly launch` in the project folder and keep it as a Node app listening on `PORT` (`server/index.ts` reads `process.env.PORT` automatically).
3. Deploy anytime with `fly deploy`.

---

## 3. Useful Scripts (Development & Testing)

If you're tweaking designs, copy, or game rules:

```bash
# Run Vite dev client (:5173) + live-reloading server (:3001) together
npm run dev

# Type-check & build the production bundle into client/dist/
npm run build

# Start the production server (serves client/dist/ on 0.0.0.0:3001)
npm start

# Run the full Vitest suite (engine, server rooms/timers, and Socket.IO E2E rounds)
npm test
```

---

## 4. What's Included

- **12 Classic ONUW Roles:** Werewolf (up to 3), Minion, Mason (2), Seer, Robber, Troublemaker, Drunk, Insomniac, Villager (up to 6), Hunter, Tanner, and Doppelganger.
- **Anti-Telltale Night Timers:** Every active role in the deck gets a fixed step timer (including roles tucked into the 3 centre cards), and tapping **Hide screen** hides your screen locally without cutting the timer short.
- **Refresh-Safe Rooms:** Refreshing, closing the tab, or leaving the site and coming back reconnects you to your seat and private view (`sessionStorage`, with a `localStorage` fallback).
- **Full Win Matrix & Overnight Recap:** Handles ties, 1-vote-each no-elimination rounds, Hunter chain-kills, Minion 0-Werewolf wins, Tanner solo wins, and a step-by-step morning recap.
