# Howling — Fix Log

## 2026-12-25 · Discussion fits the screen
Source: simulator check (no Figma node)

- **Village picture (`DayDiscussionScreen.tsx`):** The picture now takes the height left over by the text (78px up to its full size) and is cropped rather than squashed, so the end button and its hint clear the iPhone home bar. Before, the page was about 70px too tall in the full-screen app. Very small phones (375x667) still scroll about 30px.
- **Countdown (`DayDiscussionScreen.tsx`):** `pb-[6px]` → `pb-[20px]` under the digits. Most digits hang below the line in this font, which left about 37px above and 17px below; now about 37px and 31px. `6` and `8` stand about 12px taller, so the padding sits between the two cases.
- **Spacing (`DayDiscussionScreen.tsx`):** 20px between sections (was 18) and 12px above the picture (was 20), matching the other pages.

## 2026-12-25 · Open vote card sizes
Source: user request (no Figma node)

- **Player cards (`PlayerSelectGrid.tsx`, `VoterStack.tsx`):** In open vote every card keeps its original size. Voter avatars (18px, up to 3) and the vote count now sit in the row under the name instead of an added strip, so nothing grows or shifts as votes arrive. Avatars that do not fit are hidden whole; tapping the votes (44px tall area) still lists every name.
- **Labels on cards with votes:** The votes replace the `Bạn vote` / `Bạn` text. Your pick is shown by the border and filled circle, and your own card by its dimmed style.

## 2026-12-25 · Buttons at the bottom of every page
Source: user request (no Figma node)

- **Button position (`CreateRoomScreen.tsx`, `JoinRoomScreen.tsx`, `LobbyScreen.tsx`, `RoleRevealScreen.tsx`, `NightActionPanel.tsx`, `VotingScreen.tsx`, `ResultsScreen.tsx`):** The main buttons now sit at the end of the page, within thumb reach. They are not fixed: on pages taller than the screen they scroll with the content. Home and Discussion already worked this way.
- **Even spacing (same files, plus `NightScreen.tsx`, `PlayerSelectGrid.tsx`):** 20px between sections (was 16, 18 or 20), 10px between cards, 8px between a label and its cards, 6px between buttons and the hint below. Bottom page padding is 20px everywhere (was 20 or 24).
- **Revealed cards (`NightActionPanel.tsx`, `RoleRevealScreen.tsx`):** Cards are centred in the free space between the header and the button.

## 2026-12-25 · Screens open at the top
Source: simulator playtest (no Figma node)

- **Scroll position (`App.tsx`):** Each new screen now starts at the top, including when your night turn starts or ends. Before, the lobby opened partway down after Play Again.

## 2026-12-25 · Home screen support (iPhone)
Source: user request (no Figma node)

- **App icon and manifest (`client/public/`, `client/index.html`):** Adding the site to the home screen now gives a moon icon (existing logo at 50% of the icon height, on `#24213C`) named `Howling` that opens full screen at `/`, not in an old room. No install prompt and no offline mode, on purpose.
- **Notch and home bar (`tokens.css`, `App.tsx`):** The app shell is padded by the `--safe-*` insets, with a solid strip behind the clock so scrolled content does not show through. The insets are `0` where the browser reports none, so the Figma spacing is unchanged there.

## 2026-12-25 · Ver 1.1 release
Live at `howling.onrender.com`. Includes both 2026-12-25 sections below (`99fd12d`), first deployed the same day.

- **Version (`en.ts`, `vi.ts`, `package.json`):** Home screen label `Ver 1.0` → `Ver 1.1`; package version `1.1.0`.
- **Invite pill (`shared/i18n/vi.ts`):** `Invite-Only` → `Invite-only`, matching Figma and the English copy.

## 2026-12-25 · Playtest fixes & open voting
Source: playtest feedback (no Figma node; the vote-style picker, voter avatars and voter list still need a design pass)

- **Ghost players (`useGameSocket.ts`, `roomManager.ts`, `gameController.ts`):** The seat token is now also kept in `localStorage`, so closing the tab or leaving the site and returning restores the same seat. A second tab does not take over a seat that is still online (`seat_active`). Disconnected guests lose their lobby seat after 60s (`DEFAULT_LOBBY_GRACE_MS`), and rejoining under the same nickname reclaims it sooner. A phone that returns after expiry rejoins the lobby automatically.
- **Ready status (`PlayerCard.tsx`, `LobbyScreen.tsx`, `gameController.ts`):** Cards showed `connected && ready` while Start checked only `ready`. Both now require both, and dropped players show `Mất kết nối` / `Disconnected`.
- **Stuck Reveal / Vote (`gameController.ts`):** Once everyone present has acted, players disconnected for 30s (`DEFAULT_ROUND_GRACE_MS`) are skipped; in Vote they abstain. Updated the no-elimination copy, since "everyone got 1 vote" is no longer always true.
- **Accidental Back (`useDeviceGuards.ts`):** Browser Back / edge swipe is absorbed from Reveal through Vote.
- **Screen stays awake (`useDeviceGuards.ts`):** Holds a wake lock during Reveal and Night. Turn vibration was tried and removed: it reveals who is acting, and iPhone browsers do not support it.
- **Player card alignment (`PlayerSelectGrid.tsx`):** Names sit in the top row as in Figma, with the row below reserved for the selection tag, so they no longer shift when selected.
- **Vote style (`VoteModePicker.tsx`, `VotingScreen.tsx`, `PlayerSelectGrid.tsx`, `projection.ts`):** Host picks `Vote kín` (default) or `Vote công khai` in the lobby. Open mode shows the vote total and up to 4 overlapping voter avatars on each target (`VoterStack.tsx`); tapping them lists every voter's name, so cards stay the same height with 15 players. Blind mode never sends votes to other clients before Results.
- **Night wait-screen runner (`WolfRunner.tsx`, `client/src/game/wolfRunner.ts`, `NightScreen.tsx`):** Tap-to-jump werewolf game under the wait text, so waiting players keep watching and everyone is tapping. Local only. Taps are ignored for 700ms when a real turn starts. Constant speed and no score, so it stays a way to pass time. The wait card keeps its fixed `330px` size; the game is `96px` tall on every phone, centred in the space below it.
- **Vietnamese copy (`shared/i18n/vi.ts`):** Night step label changed from `BƯỚC` to `VAI TRÒ`; reviewed wording for open voting, disconnect notice and no-elimination results.

## 2026-12-25 · Figma size & alignment audit
Source: Figma page `Screen` (sections `00`–`06`), measured at 100%. The compact spacing from 2026-12-13 (titles, nav bar, margins, gaps) is kept on purpose.

- **Lobby status dot (`PlayerCard.tsx`):** Moved from the name row to the card's top-right corner.
- **Avatar sizes:** `50px` in `PlayerCard`, `PlayerSelectGrid` (own disabled card `48px`), `ResultsRow` (rows now `72px`), `NightAllyCard` and `AvatarPicker` (`44px` below 380px wide).
- **Player select card (`PlayerSelectGrid.tsx`):** `74px` → `72px` tall, radio dot up `2px`, name/tag gap `2px` → `4px`.
- **Night turn timer (`NightHeaderCard.tsx`):** Box `68px` → `62px`, digits `32px` → `28px`, unit `14px` → `12px`.
- **Card-back wordmark (`GameCard.tsx`, `NightHeaderCard.tsx`):** `HOWLING` → `Howling`, so the small-caps font shows a large H. The nav bar stays all caps.
- **Night cards (`GameCard.tsx`, `NightActionPanel.tsx`):** Selected centre card no longer lifts; swap/arrow icon is centred on card plus caption; ally cards are `10px` apart.
- **Outlined button (`Button.tsx`):** `48px` → `46px`, matching filled buttons.
- **Avatar names (`AvatarPicker.tsx`):** `13px` → `14px`.

## 2026-12-17 · Fix-Log-02
Source: Figma section `Fix-Log-02` (`node-id=2050-7065`)

- **Night action countdown (`server/gameController.ts`):** Increased `DEFAULT_STEP_DURATION_MS` from `10_000` (10s) to `15_000` (15s).
- **Night reveal status text size (`NightActionPanel.tsx`):** Updated `NightRevealHeader` right-side status text (`Đã hiện 1`, etc.) from `14px` to `12px` (`xs`, `leading-[18px]`).
- **Avatar selected text size (`AvatarPicker.tsx`):** Updated `Đã chọn {avatar}` label from `14px` to `12px` (`xs`, `leading-[18px]`).
- **Discussion timer optical centering (`DayDiscussionScreen.tsx`):** Added `pb-[6px]` to the `04:20` countdown digits to optically balance space above and below the number inside the timer card.
- **Voting status text & size (`VotingScreen.tsx`, `PlayerSelectGrid.tsx`):** Changed selected status in Voting from `Đã chọn 1` (`night.cards.selected1`) to `Đã chọn` (`night.cards.selected`) and updated `PlayerSelectGrid` status text from `14px` to `12px` (`xs`, `leading-[18px]`).

## 2026-12-15 · Fix-Log-01 (`60ab562`)
Source: Figma section `Fix-Log-01` (`node-id=2046-6987`)

- **Lobby copy rule (`LobbyScreen.tsx`):** Removed the `Chép link` button; kept `Chép mã` (plus tapping the 4-letter code) copying the full invite URL (`/?room=CODE`), while `JoinRoomScreen.tsx` extracts just the 4-letter code on paste. Added `touch-target`, `aria-label`, and `min-w-[92px]` for tap-target and label stability.
- **Role editor drop-to-0 (`LobbyScreen.tsx`):** Removed `pinnedEditRoles` and derived active vs. extra roles directly from `draftCounts`, so decrementing a role to `0` drops it back into the expand roles section.
- **Night waiting card size (`NightHeaderCard.tsx`):** Changed `wait` / `hidden` card to fixed `max-w-[330px] h-[330px] mx-auto` with balanced padding/gaps (`py-[20px] gap-[20px]`) so it renders near-square instead of a tall rectangle.
- **Day countdown alignment (`DayDiscussionScreen.tsx`):** Equalized timer card vertical padding (`py-[18px]`, `gap-[12px]`) and set `leading-[1]` on the `04:45` digits so the countdown is centered between the top label and bottom hint.
- **Results player name color (`ResultsScreen.tsx`):** Highlighted player names in `var(--color-contents-select)` (`#c6baf0`) in both the outcome summary and the overnight recap log.

## 2026-12-13 · Mobile UX & Vietnamese Copy (`134cea8`)
- **Default language (`useLanguage.ts`, `client/index.html`):** Switched first-visit default locale from `'en'` to `'vi'` (`<html lang="vi">`), keeping `localStorage` overrides.
- **Smart paste on Join (`JoinRoomScreen.tsx`):** Removed `maxLength={4}` on the `<input>` and updated `normalizeRoomCode` to parse `?room=XXXX` from pasted invite URLs.
- **Targeted mobile spacing:** Compacted `NavBar` (`78px → 60px`), `Button` (`min-h-[52px] → min-h-[46px]`), and outer padding/gaps/display headings across all screens (`Home`, `EntryIntro`, `Create`, `Join`, `Lobby`, `RoleReveal`, `Night`, `DayDiscussion`, `Voting`, `Results`) while keeping `>= 44px` tap targets.
- **Vietnamese copy updates (`shared/i18n/vi.ts`):** Updated 8 strings (`Private-Room`, `Invite-Only`, and `Host` labels) and added `lobby.copyCode` / `lobby.copyLink` keys (`shared/i18n/en.ts`, `shared/i18n/vi.ts`).
