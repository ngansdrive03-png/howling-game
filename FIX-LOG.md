# Howling — Fix Log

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
