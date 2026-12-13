import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/Button';
import { ConfirmModal } from '@/components/ConfirmModal';
import { NavBar } from '@/components/NavBar';
import { PlayerCard } from '@/components/PlayerCard';
import { RoleStepper } from '@/components/RoleStepper';
import { RoleTile } from '@/components/RoleTile';
import type { SocketErrorState } from '@/hooks/useGameSocket';
import { useLanguage } from '@/hooks/useLanguage';
import { formatPlayerWord, getRoleName } from '@shared/i18n/index';
import { CENTRE_CARD_COUNT, MAX_PLAYERS, MIN_PLAYERS, ROLE_IDS, ROLE_META } from '@shared/roles';
import type { ActionAck, PlayerView, RoleId } from '@shared/types';

export interface LobbyScreenProps {
  playerView: PlayerView;
  onLeaveRoom: () => void;
  onToggleReady: () => void;
  onUpdateRoles: (deck: RoleId[]) => Promise<ActionAck>;
  onStartGame: () => Promise<ActionAck>;
  serverError?: SocketErrorState | null;
  onClearError?: () => void;
}

type RoleCounts = Record<RoleId, number>;

function createEmptyCounts(): RoleCounts {
  return {
    werewolf: 0,
    minion: 0,
    mason: 0,
    seer: 0,
    robber: 0,
    troublemaker: 0,
    drunk: 0,
    insomniac: 0,
    villager: 0,
    hunter: 0,
    tanner: 0,
    doppelganger: 0,
  };
}

function countDeckRoles(deck: readonly RoleId[]): RoleCounts {
  const counts = createEmptyCounts();
  for (const roleId of deck) {
    if (Object.prototype.hasOwnProperty.call(counts, roleId)) {
      counts[roleId] += 1;
    }
  }
  return counts;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }

  if (typeof document === 'undefined') {
    return false;
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Lobby screen covering Host, Guest (Not Ready / Ready), Host Inline Role Editor
 * (with Add/Hide extra roles & live card-count mismatch validation), Host Leave modal,
 * and Room Closed (`Host · Left`) states (`Figma Sections 01 & 05`).
 */
export function LobbyScreen({
  playerView,
  onLeaveRoom,
  onToggleReady,
  onUpdateRoles,
  onStartGame,
  serverError,
  onClearError,
}: LobbyScreenProps) {
  const { locale, t } = useLanguage();
  const [copiedTarget, setCopiedTarget] = useState<'code' | 'link' | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [isEditingRoles, setIsEditingRoles] = useState(false);
  const [showExtraRoles, setShowExtraRoles] = useState(false);
  const [draftCounts, setDraftCounts] = useState<RoleCounts>(createEmptyCounts);
  const [pinnedEditRoles, setPinnedEditRoles] = useState<RoleId[]>([]);
  const [savingRoles, setSavingRoles] = useState(false);
  const [startingGame, setStartingGame] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const isClosed = playerView.phase === 'CLOSED';
  const playerCount = playerView.players.length;
  const targetCardCount = playerCount + CENTRE_CARD_COUNT;

  const sortedPlayers = useMemo(
    () => [...playerView.players].sort((a, b) => a.seatIndex - b.seatIndex),
    [playerView.players],
  );

  const activeDeckCounts = useMemo(
    () => countDeckRoles(playerView.selectedDeck),
    [playerView.selectedDeck],
  );

  const activeRoleEntries = useMemo(
    () =>
      ROLE_IDS.filter((roleId) => activeDeckCounts[roleId] > 0).map((roleId) => ({
        role: roleId,
        count: activeDeckCounts[roleId],
      })),
    [activeDeckCounts],
  );

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isClosed) {
      setIsEditingRoles(false);
      setShowExtraRoles(false);
      setShowLeaveConfirm(false);
    }
  }, [isClosed]);

  const handleCopy = async (target: 'code' | 'link') => {
    if (isClosed) return;
    const text =
      target === 'code'
        ? playerView.code
        : `${window.location.origin}/?room=${playerView.code}`;
    await copyTextToClipboard(text);
    setCopiedTarget(target);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedTarget(null);
      copyTimerRef.current = null;
    }, 2000);
  };

  const handleEnterEditRoles = () => {
    if (!playerView.isHost || isClosed || playerCount < MIN_PLAYERS) return;
    const counts = countDeckRoles(playerView.selectedDeck);
    setDraftCounts(counts);
    setPinnedEditRoles(ROLE_IDS.filter((roleId) => counts[roleId] > 0));
    setShowExtraRoles(false);
    setActionError(null);
    onClearError?.();
    setIsEditingRoles(true);
  };

  const handleCancelEditRoles = () => {
    setIsEditingRoles(false);
    setShowExtraRoles(false);
    setActionError(null);
    onClearError?.();
  };

  const handleAdjustRoleCount = (roleId: RoleId, delta: 1 | -1) => {
    setActionError(null);
    setDraftCounts((prev) => {
      const max = ROLE_META[roleId].maxCount;
      const next = Math.min(max, Math.max(0, (prev[roleId] ?? 0) + delta));
      if (next === prev[roleId]) return prev;
      return { ...prev, [roleId]: next };
    });
  };

  const handleAddExtraRole = (roleId: RoleId) => {
    setActionError(null);
    setPinnedEditRoles((prev) => (prev.includes(roleId) ? prev : [...prev, roleId]));
    setDraftCounts((prev) => ({
      ...prev,
      [roleId]: Math.min(ROLE_META[roleId].maxCount, Math.max(1, prev[roleId] ?? 0)),
    }));
  };

  const draftTotal = ROLE_IDS.reduce((sum, roleId) => sum + (draftCounts[roleId] ?? 0), 0);
  const deckDiff = draftTotal - targetCardCount;
  const canSaveRoles =
    playerCount >= MIN_PLAYERS &&
    deckDiff === 0 &&
    ROLE_IDS.every((roleId) => (draftCounts[roleId] ?? 0) <= ROLE_META[roleId].maxCount);

  const handleSaveRoles = async () => {
    if (!canSaveRoles || savingRoles) return;
    const nextDeck: RoleId[] = [];
    for (const roleId of ROLE_IDS) {
      const count = draftCounts[roleId] ?? 0;
      for (let i = 0; i < count; i += 1) {
        nextDeck.push(roleId);
      }
    }

    setSavingRoles(true);
    setActionError(null);
    try {
      const res = await onUpdateRoles(nextDeck);
      if (res.ok) {
        setIsEditingRoles(false);
        setShowExtraRoles(false);
      } else {
        setActionError(res.error);
      }
    } finally {
      setSavingRoles(false);
    }
  };

  const handleStartGame = async () => {
    if (startingGame || !playerView.isHost || isClosed) return;
    setStartingGame(true);
    setActionError(null);
    try {
      const res = await onStartGame();
      if (!res.ok) {
        setActionError(res.error);
      }
    } finally {
      setStartingGame(false);
    }
  };

  const me = playerView.players.find((p) => p.id === playerView.myPlayerId);
  const amReady = Boolean(me?.ready);
  const unreadyGuests = playerView.players.filter((p) => !p.isHost && !p.ready).length;
  const extraRoles = ROLE_IDS.filter((roleId) => !pinnedEditRoles.includes(roleId));

  const closedPlayerCount = playerView.players.filter((p) => !(isClosed && p.isHost)).length;
  const effectiveDeckPlayers = Math.max(MIN_PLAYERS, playerCount);

  let editSubtitleText: string;
  let editSubtitleError = false;
  if (playerCount < MIN_PLAYERS) {
    editSubtitleText = t('lobby.error.minPlayers');
    editSubtitleError = true;
  } else if (deckDiff < 0) {
    editSubtitleText = t('lobby.roles.tooFew', {
      current: draftTotal,
      target: targetCardCount,
      diff: -deckDiff,
    });
    editSubtitleError = true;
  } else if (deckDiff > 0) {
    editSubtitleText = t('lobby.roles.tooMany', {
      current: draftTotal,
      target: targetCardCount,
      diff: deckDiff,
    });
    editSubtitleError = true;
  } else {
    editSubtitleText = t('lobby.rolesSubtitle', {
      cards: draftTotal,
      players: playerCount,
      centre: CENTRE_CARD_COUNT,
    });
  }

  let hostStartErrorHint: string | undefined;
  if (playerCount < MIN_PLAYERS) {
    hostStartErrorHint = t('lobby.error.minPlayers');
  } else if (unreadyGuests > 0) {
    hostStartErrorHint = t('lobby.error.notReady', {
      count: unreadyGuests,
      playerWord: formatPlayerWord(locale, unreadyGuests),
    });
  } else if (actionError === 'min_players' || serverError?.code === 'min_players') {
    hostStartErrorHint = t('lobby.error.minPlayers');
  }

  const canHostStart = playerCount >= MIN_PLAYERS && unreadyGuests === 0 && !startingGame;

  return (
    <div className="flex-1 flex flex-col w-full bg-[var(--color-background-primary)]">
      <NavBar
        variant="leave"
        onLeave={() => {
          if (playerView.isHost && !isClosed) {
            setShowLeaveConfirm(true);
          } else {
            onLeaveRoom();
          }
        }}
      />

      <main className="flex-1 px-[20px] pb-[24px] flex flex-col gap-[18px]">
        {/* Header & Room Code Card */}
        <section className="flex flex-col gap-[8px] w-full">
          <h1 className="font-serif-display text-[28px] leading-[34px] font-medium text-[var(--color-contents-primary)]">
            {isClosed ? t('lobby.titleClosed') : t('lobby.title')}
          </h1>

          <div className="w-full bg-[var(--color-surface-primary)] border border-[var(--color-border-primary)] rounded-[var(--radius-16)] px-[14px] py-[12px] flex flex-col gap-[4px]">
            <p className="text-[10px] leading-[15px] font-semibold tracking-[0.04em] uppercase text-[var(--color-contents-secondary)]">
              {t('nav.privateRoom')}
            </p>
            <div className="flex items-center justify-between gap-[10px] min-h-[34px]">
              <button
                type="button"
                onClick={() => handleCopy('code')}
                disabled={isClosed}
                title={t('lobby.copyCode')}
                className="font-serif-display text-[32px] leading-[34px] font-medium tracking-[0.02em] text-[var(--color-contents-primary)] tabular-nums text-left cursor-pointer disabled:cursor-not-allowed hover:opacity-90 active:scale-[0.98] transition-all"
              >
                {playerView.code}
              </button>

              <div className="flex items-center gap-[6px] shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopy('code')}
                  disabled={isClosed}
                  aria-label={t('lobby.copyCode')}
                  className={`touch-target h-[34px] px-[10px] py-[6px] rounded-[var(--radius-100)] inline-flex items-center justify-center text-[12px] leading-[18px] font-medium whitespace-nowrap shrink-0 transition-all select-none ${
                    isClosed
                      ? 'bg-[var(--color-button-disable-bg)] border border-[var(--color-border-primary)] text-[var(--color-button-disable-label)] opacity-70 cursor-not-allowed'
                      : 'bg-[var(--color-button-accent-bg)] text-[var(--color-button-accent-label)] cursor-pointer hover:brightness-110 active:scale-95'
                  }`}
                >
                  {copiedTarget === 'code' ? t('lobby.shareCopied') : t('lobby.copyCode')}
                </button>

                <button
                  type="button"
                  onClick={() => handleCopy('link')}
                  disabled={isClosed}
                  aria-label={t('lobby.copyLink')}
                  className={`touch-target h-[34px] px-[10px] py-[6px] rounded-[var(--radius-100)] inline-flex items-center justify-center text-[12px] leading-[18px] font-medium whitespace-nowrap shrink-0 transition-all select-none border ${
                    isClosed
                      ? 'bg-[var(--color-button-disable-bg)] border-[var(--color-border-primary)] text-[var(--color-button-disable-label)] opacity-70 cursor-not-allowed'
                      : 'bg-[var(--color-surface-primary)] border-[var(--color-border-primary)] text-[var(--color-contents-primary)] cursor-pointer hover:border-[var(--color-border-select)]/60 active:scale-95'
                  }`}
                >
                  {copiedTarget === 'link' ? t('lobby.shareCopied') : t('lobby.copyLink')}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Players Section */}
        <section className="flex flex-col gap-[12px] w-full">
          <div className="flex items-center justify-between gap-[8px] w-full">
            <h2 className="text-[16px] leading-[24px] font-semibold text-[var(--color-contents-primary)]">
              {t('lobby.playersHeader')}
            </h2>
            <span
              className={`text-[11px] leading-[16.5px] font-normal tabular-nums ${
                isClosed ? 'text-[var(--color-status-error)]' : 'text-[var(--color-contents-secondary)]'
              }`}
            >
              {isClosed
                ? t('lobby.playersCountCompact', { count: closedPlayerCount, max: MAX_PLAYERS })
                : t('lobby.playersCount', { count: playerCount, max: MAX_PLAYERS })}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-[10px] w-full">
            {sortedPlayers.map((player) => (
              <PlayerCard
                key={player.id}
                player={player}
                isMe={player.id === playerView.myPlayerId}
                hostLeft={isClosed}
              />
            ))}
          </div>
        </section>

        {/* Roles Section (hidden when room closed) */}
        {!isClosed && (
          <section className="flex flex-col gap-[12px] w-full">
            {isEditingRoles && playerView.isHost ? (
              <>
                <div className="flex flex-col gap-[4px] w-full">
                  <h2 className="text-[16px] leading-[24px] font-semibold text-[var(--color-contents-primary)]">
                    {t('lobby.roles.editHeader')}
                  </h2>
                  <p
                    role={editSubtitleError ? 'alert' : undefined}
                    className={`text-[12px] leading-[18px] font-normal tabular-nums ${
                      editSubtitleError
                        ? 'text-[var(--color-status-error)]'
                        : 'text-[var(--color-contents-secondary)]'
                    }`}
                  >
                    {editSubtitleText}
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-[10px] w-full">
                  {pinnedEditRoles.map((roleId) => {
                    const count = draftCounts[roleId] ?? 0;
                    return (
                      <div key={roleId} className="flex flex-col gap-[6px] min-w-0">
                        <RoleTile role={roleId} count={count} dimmed={count === 0} />
                        <RoleStepper
                          value={count}
                          min={0}
                          max={ROLE_META[roleId].maxCount}
                          label={getRoleName(locale, roleId)}
                          onIncrement={() => handleAdjustRoleCount(roleId, 1)}
                          onDecrement={() => handleAdjustRoleCount(roleId, -1)}
                        />
                      </div>
                    );
                  })}

                  {extraRoles.length > 0 && (
                    <RoleTile
                      action={showExtraRoles ? 'hide' : 'add'}
                      onClick={() => setShowExtraRoles((prev) => !prev)}
                      className="self-start"
                    />
                  )}
                </div>

                {showExtraRoles && extraRoles.length > 0 && (
                  <>
                    <div className="w-full h-px bg-[var(--color-border-primary)] my-[2px]" />
                    <div className="grid grid-cols-3 gap-[10px] w-full">
                      {extraRoles.map((roleId) => {
                        const roleName = getRoleName(locale, roleId);
                        return (
                          <button
                            key={roleId}
                            type="button"
                            onClick={() => handleAddExtraRole(roleId)}
                            aria-label={`${t('lobby.roles.add')}: ${roleName}`}
                            className="w-full text-left rounded-[var(--radius-12)] cursor-pointer group focus-visible:outline-none"
                          >
                            <RoleTile
                              role={roleId}
                              count={0}
                              dimmed
                              className="group-hover:border-[var(--color-border-select)]/60 group-focus-visible:border-[var(--color-border-select)] transition-colors"
                            />
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </>
            ) : (
              <>
                <div className="flex flex-col gap-[4px] w-full">
                  <h2 className="text-[16px] leading-[24px] font-semibold text-[var(--color-contents-primary)]">
                    {t('lobby.rolesHeader')}
                  </h2>
                  <p className="text-[12px] leading-[18px] font-normal text-[var(--color-contents-secondary)]">
                    {t('lobby.rolesSubtitle', {
                      cards: playerView.selectedDeck.length,
                      players: effectiveDeckPlayers,
                      centre: CENTRE_CARD_COUNT,
                    })}
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-[10px] w-full">
                  {activeRoleEntries.map(({ role, count }) => (
                    <RoleTile key={role} role={role} count={count} />
                  ))}

                  {playerView.isHost && (
                    <RoleTile
                      action="edit"
                      onClick={handleEnterEditRoles}
                      disabled={playerCount < MIN_PLAYERS}
                    />
                  )}
                </div>
              </>
            )}
          </section>
        )}

        {/* Footer CTA */}
        <section className="w-full">
          {isClosed ? (
            <Button
              variant="primary"
              onClick={onLeaveRoom}
              hintText={t('lobby.cta.hostLeftHint')}
              hintVariant="error"
            >
              {t('lobby.cta.backToHome')}
            </Button>
          ) : isEditingRoles && playerView.isHost ? (
            <div className="flex flex-col gap-[8px] w-full">
              <Button
                variant={canSaveRoles && !savingRoles ? 'primary' : 'disabled'}
                disabled={!canSaveRoles || savingRoles}
                onClick={handleSaveRoles}
              >
                {t('lobby.cta.saveRoles')}
              </Button>
              <Button variant="accent" onClick={handleCancelEditRoles}>
                {t('lobby.cta.cancel')}
              </Button>
            </div>
          ) : playerView.isHost ? (
            <Button
              variant={canHostStart ? 'primary' : 'disabled'}
              disabled={!canHostStart}
              onClick={handleStartGame}
              hintText={hostStartErrorHint}
              hintVariant={hostStartErrorHint ? 'error' : 'default'}
            >
              {t('lobby.cta.startGame')}
            </Button>
          ) : amReady ? (
            <Button
              variant="accent"
              onClick={onToggleReady}
              hintText={t('lobby.cta.readyHint')}
            >
              {t('lobby.cta.readyChecked')}
            </Button>
          ) : (
            <Button variant="primary" onClick={onToggleReady}>
              {t('lobby.cta.ready')}
            </Button>
          )}
        </section>
      </main>

      <ConfirmModal
        open={showLeaveConfirm}
        title={t('modal.leaveHostTitle')}
        body={t('modal.leaveHostBody')}
        confirmLabel={t('modal.leaveHostConfirm')}
        cancelLabel={t('modal.leaveCancel')}
        confirmTone="danger"
        onConfirm={() => {
          setShowLeaveConfirm(false);
          onLeaveRoom();
        }}
        onCancel={() => setShowLeaveConfirm(false)}
      />
    </div>
  );
}
