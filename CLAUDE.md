# Howling

Mobile-first **One Night Ultimate Werewolf** web game (3–15 players), English + Vietnamese. One Node service: Express serves the built client and Socket.IO handles real-time play. See `README.md` for hosting and play instructions.

## Commands

```bash
npm run dev      # Vite client (:5173) + live-reload server (:3001)
npm run build    # tsc --noEmit && vite build -> client/dist/
npm start        # production server on 0.0.0.0:3001
npm test         # vitest run (engine, server rooms/timers, Socket.IO e2e)
```

If `node` is not installed globally, use the bundled runtime first:
`export PATH="$PWD/.tools/node/bin:$PATH"` (`.tools/` and `node_modules/` are gitignored).

## Layout

- `shared/` — game logic and types used by both sides: `engine/` (deck, night, voting, projection), `roles.ts`, `types.ts`, `i18n/` (`en.ts`, `vi.ts`).
- `server/` — `index.ts` (Express + Socket.IO), `roomManager.ts`, `gameController.ts` (night/day timers and phase flow).
- `client/src/` — React 19 + Tailwind 4: `screens/`, `components/`, `hooks/` (`useGameSocket`, `useLanguage`), `styles/tokens.css`.
- `tests/engine`, `tests/server` — Vitest; `fullRound.e2e.test.ts` runs a whole round over Socket.IO.

## Conventions

- **Default language is Vietnamese** (`vi`); every user-facing string must exist in both `shared/i18n/en.ts` and `shared/i18n/vi.ts` (`tests/engine/i18n.test.ts` checks this).
- Each player's role stays private: clients only receive their own projection (`shared/engine/projection.ts`). Do not leak other players' roles in socket payloads.
- Keep tap targets at least 44px; spacing and sizes follow the Figma-driven values recorded in `FIX-LOG.md`.
- UI changes come from Figma "Fix-Log" sections. Record each batch in `FIX-LOG.md` (date, Figma node, file and change).
- Run `npm test` and `npm run build` before calling a change done.
