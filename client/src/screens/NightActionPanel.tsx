import { useMemo, useState } from 'react';
import { AVATAR_ASSETS, ROLE_ASSETS } from '@/assets';
import { Button } from '@/components/Button';
import { GameCard } from '@/components/GameCard';
import { NightHeaderCard } from '@/components/NightHeaderCard';
import { PlayerSelectGrid } from '@/components/PlayerSelectGrid';
import { useLanguage } from '@/hooks/useLanguage';
import { getRoleName, getTeamName } from '@shared/i18n/index';
import { ROLE_META } from '@shared/roles';
import type {
  CentreIndex,
  Locale,
  NightActionInput,
  NightPlayerView,
  PublicPlayerView,
  RoleId,
} from '@shared/types';

const CENTRE_INDICES: readonly CentreIndex[] = [0, 1, 2] as const;

export interface NightActionPanelProps {
  night: NightPlayerView;
  players: PublicPlayerView[];
  myPlayerId: string;
  secondsRemaining: number;
  submitting: boolean;
  onSubmitAction: (action: NightActionInput) => Promise<void>;
  onHideScreen: () => void;
}

function formatRevealCount(locale: Locale, t: (key: 'night.cards.reveal1' | 'night.cards.reveal2') => string, count: number): string {
  if (count === 1) return t('night.cards.reveal1');
  if (count === 2) return t('night.cards.reveal2');
  return locale === 'vi' ? `Đã hiện ${count}` : `${count} revealed`;
}

function formatSelectedCount(
  t: (key: 'night.cards.selected1' | 'night.cards.selected2') => string,
  count: number,
): string {
  if (count === 1) return t('night.cards.selected1');
  if (count >= 2) return t('night.cards.selected2');
  return '';
}

interface NightRevealHeaderProps {
  left: string;
  right?: string;
  rightHighlight?: boolean;
}

function NightRevealHeader({ left, right, rightHighlight = true }: NightRevealHeaderProps) {
  return (
    <div className="flex items-center justify-between gap-2 w-full">
      <span className="text-[14px] leading-[21px] font-medium text-[var(--color-contents-primary)]">
        {left}
      </span>
      {right && (
        <span
          className={`text-[12px] leading-[18px] font-medium text-right shrink-0 tabular-nums ${
            rightHighlight
              ? 'text-[var(--color-contents-select)]'
              : 'text-[var(--color-contents-secondary)]'
          }`}
        >
          {right}
        </span>
      )}
    </div>
  );
}

interface NightAllyCardProps {
  player: PublicPlayerView;
  role: RoleId;
}

/** Matches Figma `Other Role Reveal` (`84:1529`) for Werewolf pack, Minion, and Mason allies. */
function NightAllyCard({ player, role }: NightAllyCardProps) {
  const { locale } = useLanguage();
  const roleName = getRoleName(locale, role);

  return (
    <div className="w-full bg-[var(--color-input-bg)] border border-[var(--color-input-border-default)] rounded-[var(--radius-12)] px-[14px] py-[12px] flex items-center justify-between gap-[12px]">
      <div className="flex items-center gap-[16px] min-w-0 flex-1">
        <img
          src={AVATAR_ASSETS[player.avatar]}
          alt=""
          aria-hidden="true"
          width={50}
          height={50}
          className="w-[50px] h-[50px] rounded-full shrink-0"
        />
        <div className="flex-1 min-w-0 flex flex-col">
          <p className="truncate font-serif-display text-[28px] leading-[35px] font-medium text-[var(--color-contents-primary)]">
            {player.nickname}
          </p>
          <p className="truncate text-[16px] leading-[24px] font-normal text-[var(--color-contents-accent)]">
            {roleName}
          </p>
        </div>
      </div>

      <img
        src={ROLE_ASSETS[role]}
        alt=""
        aria-hidden="true"
        width={48}
        height={48}
        className="w-[48px] h-[48px] shrink-0"
      />
    </div>
  );
}

interface NightCentreCardsPickerProps {
  selectedIndices: CentreIndex[];
  onToggleIndex: (index: CentreIndex) => void;
  disabled?: boolean;
  headerLabel?: string;
  statusText?: string;
  statusHighlight?: boolean;
  footerHint?: string;
}

function NightCentreCardsPicker({
  selectedIndices,
  onToggleIndex,
  disabled = false,
  headerLabel,
  statusText,
  statusHighlight = true,
  footerHint,
}: NightCentreCardsPickerProps) {
  const { t } = useLanguage();

  return (
    <div className="flex flex-col gap-[8px] w-full">
      <NightRevealHeader
        left={headerLabel ?? t('night.cards.section')}
        right={statusText}
        rightHighlight={statusHighlight}
      />

      <div className="grid grid-cols-3 gap-[10px] w-full justify-items-center">
        {CENTRE_INDICES.map((idx) => {
          const isSelected = selectedIndices.includes(idx);
          const cardLabel = t('night.cards.cardNumber', { num: idx + 1 });
          return (
            <GameCard
              key={idx}
              variant={isSelected ? 'selected' : 'faceDown'}
              size="compact"
              caption={cardLabel}
              captionHighlight={isSelected}
              onClick={() => onToggleIndex(idx)}
              disabled={disabled}
              ariaLabel={cardLabel}
            />
          );
        })}
      </div>

      {footerHint && (
        <p className="text-[14px] leading-[21px] font-medium text-[var(--color-contents-secondary)]">
          {footerHint}
        </p>
      )}
    </div>
  );
}

type CardPairIcon = 'arrow' | 'swap' | 'copy';

interface NightCardComparisonProps {
  leftVariant: 'selected' | 'revealed';
  leftRole?: RoleId;
  leftCaption: string;
  rightVariant: 'selected' | 'revealed';
  rightRole?: RoleId;
  rightCaption: string;
  icon: CardPairIcon;
  /** Centres the pair in the space above the button; off when more content follows it. */
  fill?: boolean;
}

function NightCardComparison({
  leftVariant,
  leftRole,
  leftCaption,
  rightVariant,
  rightRole,
  rightCaption,
  icon,
  fill = true,
}: NightCardComparisonProps) {
  return (
    <div
      className={`w-full flex items-center justify-center gap-[15px] ${fill ? 'flex-1' : ''}`}
    >
      <GameCard
        variant={leftVariant}
        size="compact"
        role={leftRole}
        caption={leftCaption}
        captionHighlight
      />

      <span
        aria-hidden="true"
        className="w-[24px] h-[24px] shrink-0 flex items-center justify-center text-[var(--color-contents-secondary)]"
      >
        {icon === 'arrow' && (
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M5 12h14" />
            <path d="M13 6l6 6-6 6" />
          </svg>
        )}
        {icon === 'swap' && (
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M17 2l4 4-4 4" />
            <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
            <path d="M7 22l-4-4 4-4" />
            <path d="M21 13v1a4 4 0 0 1-4 4H3" />
          </svg>
        )}
        {icon === 'copy' && (
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </svg>
        )}
      </span>

      <GameCard
        variant={rightVariant}
        size="compact"
        role={rightRole}
        caption={rightCaption}
        captionHighlight
      />
    </div>
  );
}

function HideScreenCta({ onHideScreen }: { onHideScreen: () => void }) {
  const { t } = useLanguage();
  return (
    <Button
      variant="primary"
      onClick={onHideScreen}
      hintText={t('night.cta.timerHint')}
      wrapperClassName="mt-auto"
    >
      {t('night.cta.hideScreen')}
    </Button>
  );
}

/**
 * Renders the active Night turn UI across all 12 roles and Doppelganger compound flows.
 * Selection state is held locally and reset by parent key when step/round transitions.
 */
export function NightActionPanel({
  night,
  players,
  myPlayerId,
  secondsRemaining,
  submitting,
  onSubmitAction,
  onHideScreen,
}: NightActionPanelProps) {
  const { locale, t } = useLanguage();

  const [selectedCentre, setSelectedCentre] = useState<CentreIndex[]>([]);
  const [selectedPlayers, setSelectedPlayers] = useState<string[]>([]);
  const [doppelgangerContinued, setDoppelgangerContinued] = useState(false);

  const playerMap = useMemo(() => {
    const map = new Map<string, PublicPlayerView>();
    for (const p of players) {
      map.set(p.id, p);
    }
    return map;
  }, [players]);

  const sortedPlayers = useMemo(
    () => [...players].sort((a, b) => a.seatIndex - b.seatIndex),
    [players],
  );

  const step = night.stepIndex + 1;
  const total = Math.max(1, night.totalSteps);
  const knowledge = night.knowledge;
  const activeRole = night.activeRole;

  if (!activeRole) {
    return null;
  }

  const getName = (id: string) => playerMap.get(id)?.nickname ?? '';

  const toggleSingleCentre = (idx: CentreIndex) => {
    if (submitting) return;
    setSelectedCentre((prev) => (prev[0] === idx ? [] : [idx]));
  };

  const toggleSeerCentre = (idx: CentreIndex) => {
    if (submitting || selectedPlayers.length > 0) return;
    setSelectedCentre((prev) => {
      if (prev.includes(idx)) {
        return prev.filter((item) => item !== idx);
      }
      if (prev.length >= 2) {
        return [prev[1], idx];
      }
      return [...prev, idx];
    });
  };

  const toggleSinglePlayer = (id: string) => {
    if (submitting) return;
    setSelectedPlayers((prev) => (prev[0] === id ? [] : [id]));
  };

  const toggleSeerPlayer = (id: string) => {
    if (submitting || selectedCentre.length > 0) return;
    setSelectedPlayers((prev) => (prev[0] === id ? [] : [id]));
  };

  const toggleTwoPlayers = (id: string) => {
    if (submitting) return;
    setSelectedPlayers((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= 2) {
        return [prev[1], id];
      }
      return [...prev, id];
    });
  };

  const renderMinionWolvesSection = (wolfIds: string[]) => {
    const wolves = wolfIds
      .map((id) => playerMap.get(id))
      .filter((p): p is PublicPlayerView => Boolean(p));

    return (
      <div className="w-full flex flex-col gap-[8px]">
        <NightRevealHeader
          left={t('night.minion.section')}
          right={
            wolves.length > 0
              ? formatRevealCount(locale, t, wolves.length)
              : t('night.cards.none')
          }
        />

        {wolves.length > 0 ? (
          <>
            <div className="flex flex-col gap-[10px] w-full">
              {wolves.map((wolf) => (
                <NightAllyCard key={wolf.id} player={wolf} role="werewolf" />
              ))}
            </div>
            <p className="text-[14px] leading-[21px] font-normal text-[var(--color-contents-secondary)]">
              {t('night.minion.note')}
            </p>
          </>
        ) : (
          <p className="text-[14px] leading-[21px] font-normal text-[var(--color-contents-primary)]">
            {t('night.minion.noWerewolf')}
          </p>
        )}
      </div>
    );
  };

  const renderActionSubRole = (effectiveRole: RoleId, viaDoppelganger: boolean) => {
    const oldRoleCard: RoleId = viaDoppelganger ? 'doppelganger' : effectiveRole;

    if (effectiveRole === 'seer') {
      if (knowledge?.peekedPlayer) {
        const targetName = getName(knowledge.peekedPlayer.playerId);
        const roleName = getRoleName(locale, knowledge.peekedPlayer.role);
        return (
          <>
            <NightHeaderCard
              variant="active"
              role="seer"
              step={step}
              total={total}
              description={t('night.seer.revealPlayer', { name: targetName, role: roleName })}
              secondsRemaining={secondsRemaining}
            />
            <div className="flex-1 w-full flex items-center justify-center">
              <GameCard
                variant="revealed"
                size="compact"
                role={knowledge.peekedPlayer.role}
                caption={targetName}
                captionHighlight
              />
            </div>
            <HideScreenCta onHideScreen={onHideScreen} />
          </>
        );
      }

      if (knowledge?.peekedCentre && knowledge.peekedCentre.length >= 2) {
        const [first, second] = knowledge.peekedCentre;
        return (
          <>
            <NightHeaderCard
              variant="active"
              role="seer"
              step={step}
              total={total}
              description={t('night.seer.revealCards', {
                num1: first.centreIndex + 1,
                role1: getRoleName(locale, first.role),
                num2: second.centreIndex + 1,
                role2: getRoleName(locale, second.role),
              })}
              secondsRemaining={secondsRemaining}
            />
            <div className="flex-1 w-full flex items-center justify-center gap-[20px]">
              {[first, second].map((item) => (
                <GameCard
                  key={item.centreIndex}
                  variant="revealed"
                  size="compact"
                  role={item.role}
                  caption={t('night.cards.cardNumber', { num: item.centreIndex + 1 })}
                  captionHighlight
                />
              ))}
            </div>
            <HideScreenCta onHideScreen={onHideScreen} />
          </>
        );
      }

      if (night.actionDone) {
        return (
          <>
            <NightHeaderCard
              variant="active"
              role="seer"
              step={step}
              total={total}
              description={t('night.seer.desc')}
              secondsRemaining={secondsRemaining}
            />
            <HideScreenCta onHideScreen={onHideScreen} />
          </>
        );
      }

      const pickedPlayerId = selectedPlayers[0];
      const pickedPlayerName = pickedPlayerId ? getName(pickedPlayerId) : '';
      const canSubmitPlayer = Boolean(pickedPlayerId);
      const canSubmitCentre = selectedCentre.length === 2;
      const canSubmit = (canSubmitPlayer || canSubmitCentre) && !submitting;

      let primaryLabel = t('night.seer.ctaChoose');
      if (canSubmitPlayer) {
        primaryLabel = t('night.seer.ctaRevealPlayer', { name: pickedPlayerName });
      } else if (canSubmitCentre) {
        primaryLabel = t('night.seer.ctaRevealCards');
      }

      const handleSeerSubmit = () => {
        if (!canSubmit) return;
        if (pickedPlayerId) {
          void onSubmitAction({ type: 'seer_player', targetPlayerId: pickedPlayerId });
        } else if (selectedCentre.length === 2) {
          void onSubmitAction({
            type: 'seer_centre',
            centreIndices: [selectedCentre[0], selectedCentre[1]],
          });
        }
      };

      return (
        <>
          <NightHeaderCard
            variant="active"
            role="seer"
            step={step}
            total={total}
            description={t('night.seer.desc')}
            secondsRemaining={secondsRemaining}
          />

          <div className="w-full flex flex-col gap-[20px]">
            <PlayerSelectGrid
              players={sortedPlayers}
              myPlayerId={myPlayerId}
              selectedIds={selectedPlayers}
              onTogglePlayer={toggleSeerPlayer}
              maxSelect={1}
              disabled={selectedCentre.length > 0 || submitting}
              headerLabel={t('night.seer.choice1')}
              statusText={selectedPlayers.length > 0 ? t('night.cards.selected1') : ''}
            />

            <div className="flex items-center gap-[10px] w-full">
              <span className="flex-1 h-px bg-[var(--color-border-primary)]" />
              <span className="text-[14px] leading-[21px] font-medium uppercase text-[var(--color-contents-primary)]">
                {t('night.seer.div')}
              </span>
              <span className="flex-1 h-px bg-[var(--color-border-primary)]" />
            </div>

            <NightCentreCardsPicker
              selectedIndices={selectedCentre}
              onToggleIndex={toggleSeerCentre}
              disabled={selectedPlayers.length > 0 || submitting}
              headerLabel={t('night.seer.choice2')}
              statusText={
                selectedCentre.length === 1
                  ? t('night.seer.ctaError')
                  : selectedCentre.length === 2
                    ? t('night.cards.selected2')
                    : undefined
              }
              statusHighlight={selectedCentre.length === 2}
            />
          </div>

          <div className="mt-auto w-full flex flex-col items-center gap-[6px]">
            <div className="w-full flex flex-col gap-[8px]">
              <Button
                variant={canSubmit ? 'primary' : 'disabled'}
                disabled={!canSubmit}
                onClick={handleSeerSubmit}
              >
                {primaryLabel}
              </Button>
              <Button
                variant="accent"
                disabled={submitting}
                onClick={() => void onSubmitAction({ type: 'skip' })}
              >
                {t('night.seer.ctaSkip')}
              </Button>
            </div>
            <p className="w-full text-center text-[12px] leading-[18px] text-[var(--color-contents-secondary)]">
              {t('night.seer.ctaHint')}
            </p>
          </div>
        </>
      );
    }

    if (effectiveRole === 'robber') {
      if (knowledge?.robberResult) {
        const { targetId, newRole } = knowledge.robberResult;
        const targetName = getName(targetId);
        const newRoleName = getRoleName(locale, newRole);
        const rawTeam = ROLE_META[newRole].team;
        const teamName = getTeamName(locale, rawTeam);

        return (
          <>
            <NightHeaderCard
              variant="active"
              role="robber"
              step={step}
              total={total}
              description={t('night.robber.swapped', {
                name: targetName,
                role: newRoleName,
                team: teamName,
              })}
              secondsRemaining={secondsRemaining}
            />
            <NightCardComparison
              leftVariant="revealed"
              leftRole={oldRoleCard}
              leftCaption={t('night.cards.oldRole')}
              rightVariant="revealed"
              rightRole={newRole}
              rightCaption={t('night.cards.newRole')}
              icon="arrow"
            />
            <HideScreenCta onHideScreen={onHideScreen} />
          </>
        );
      }

      if (night.actionDone) {
        return (
          <>
            <NightHeaderCard
              variant="active"
              role="robber"
              step={step}
              total={total}
              description={t('night.robber.desc')}
              secondsRemaining={secondsRemaining}
            />
            <HideScreenCta onHideScreen={onHideScreen} />
          </>
        );
      }

      const targetId = selectedPlayers[0];
      const targetName = targetId ? getName(targetId) : '';
      const canSubmit = Boolean(targetId) && !submitting;

      return (
        <>
          <NightHeaderCard
            variant="active"
            role="robber"
            step={step}
            total={total}
            description={t('night.robber.desc')}
            secondsRemaining={secondsRemaining}
          />

          <PlayerSelectGrid
            players={sortedPlayers}
            myPlayerId={myPlayerId}
            selectedIds={selectedPlayers}
            onTogglePlayer={toggleSinglePlayer}
            maxSelect={1}
            disabled={submitting}
            headerLabel={t('night.seer.choice1')}
            statusText={
              selectedPlayers.length > 0
                ? formatSelectedCount(t, selectedPlayers.length)
                : t('night.robber.ctaChoose')
            }
          />

          <div className="mt-auto w-full flex flex-col items-center gap-[6px]">
            <div className="w-full flex flex-col gap-[8px]">
              <Button
                variant={canSubmit ? 'primary' : 'disabled'}
                disabled={!canSubmit}
                onClick={() => {
                  if (targetId) {
                    void onSubmitAction({ type: 'robber_swap', targetPlayerId: targetId });
                  }
                }}
              >
                {targetId ? t('night.robber.ctaSwap', { name: targetName }) : t('night.robber.ctaChoose')}
              </Button>
              <Button
                variant="accent"
                disabled={submitting}
                onClick={() => void onSubmitAction({ type: 'skip' })}
              >
                {t('night.robber.ctaSkip')}
              </Button>
            </div>
            <p className="w-full text-center text-[12px] leading-[18px] text-[var(--color-contents-secondary)]">
              {t('night.robber.ctaHint')}
            </p>
          </div>
        </>
      );
    }

    if (effectiveRole === 'troublemaker') {
      if (knowledge?.troublemakerResult) {
        const nameA = getName(knowledge.troublemakerResult.targetAId);
        const nameB = getName(knowledge.troublemakerResult.targetBId);
        return (
          <>
            <NightHeaderCard
              variant="active"
              role="troublemaker"
              step={step}
              total={total}
              description={t('night.troublemaker.swapped', { nameA, nameB })}
              secondsRemaining={secondsRemaining}
            />
            <NightCardComparison
              leftVariant="selected"
              leftCaption={nameA}
              rightVariant="selected"
              rightCaption={nameB}
              icon="swap"
            />
            <HideScreenCta onHideScreen={onHideScreen} />
          </>
        );
      }

      if (night.actionDone) {
        return (
          <>
            <NightHeaderCard
              variant="active"
              role="troublemaker"
              step={step}
              total={total}
              description={t('night.troublemaker.desc')}
              secondsRemaining={secondsRemaining}
            />
            <HideScreenCta onHideScreen={onHideScreen} />
          </>
        );
      }

      const [idA, idB] = selectedPlayers;
      const canSubmit = selectedPlayers.length === 2 && !submitting;

      return (
        <>
          <NightHeaderCard
            variant="active"
            role="troublemaker"
            step={step}
            total={total}
            description={t('night.troublemaker.desc')}
            secondsRemaining={secondsRemaining}
          />

          <PlayerSelectGrid
            players={sortedPlayers}
            myPlayerId={myPlayerId}
            selectedIds={selectedPlayers}
            onTogglePlayer={toggleTwoPlayers}
            maxSelect={2}
            disabled={submitting}
            headerLabel={t('night.troublemaker.ctaChoose')}
            statusText={
              selectedPlayers.length > 0
                ? formatSelectedCount(t, selectedPlayers.length)
                : t('night.troublemaker.ctaChoose')
            }
          />

          <div className="mt-auto w-full flex flex-col items-center gap-[6px]">
            <div className="w-full flex flex-col gap-[8px]">
              <Button
                variant={canSubmit ? 'primary' : 'disabled'}
                disabled={!canSubmit}
                onClick={() => {
                  if (idA && idB) {
                    void onSubmitAction({
                      type: 'troublemaker_swap',
                      targetPlayerIds: [idA, idB],
                    });
                  }
                }}
              >
                {canSubmit
                  ? t('night.troublemaker.ctaSwap', {
                      nameA: getName(idA),
                      nameB: getName(idB),
                    })
                  : t('night.troublemaker.ctaChoose')}
              </Button>
              <Button
                variant="accent"
                disabled={submitting}
                onClick={() => void onSubmitAction({ type: 'skip' })}
              >
                {t('night.troublemaker.ctaSkip')}
              </Button>
            </div>
            <p className="w-full text-center text-[12px] leading-[18px] text-[var(--color-contents-secondary)]">
              {t('night.troublemaker.ctaHint')}
            </p>
          </div>
        </>
      );
    }

    // Drunk (mandatory blind swap with 1 centre card)
    if (knowledge?.drunkResult) {
      return (
        <>
          <NightHeaderCard
            variant="active"
            role="drunk"
            step={step}
            total={total}
            description={t('night.drunk.swapped', { num: knowledge.drunkResult.centreIndex + 1 })}
            secondsRemaining={secondsRemaining}
          />
          <NightCardComparison
            leftVariant="revealed"
            leftRole={oldRoleCard}
            leftCaption={t('night.cards.oldRole')}
            rightVariant="selected"
            rightCaption={t('night.cards.newRole')}
            icon="arrow"
          />
          <HideScreenCta onHideScreen={onHideScreen} />
        </>
      );
    }

    const pickedCentre = selectedCentre[0];
    const canSubmitDrunk = pickedCentre !== undefined && !submitting;

    return (
      <>
        <NightHeaderCard
          variant="active"
          role="drunk"
          step={step}
          total={total}
          description={t('night.drunk.desc')}
          secondsRemaining={secondsRemaining}
        />

        <NightCentreCardsPicker
          selectedIndices={selectedCentre}
          onToggleIndex={toggleSingleCentre}
          disabled={submitting}
          statusText={pickedCentre !== undefined ? t('night.cards.selected1') : undefined}
          footerHint={pickedCentre === undefined ? t('night.cards.sectionHint') : undefined}
        />

        <Button
          variant={canSubmitDrunk ? 'primary' : 'disabled'}
          disabled={!canSubmitDrunk}
          hintText={t('night.drunk.ctaHint')}
          wrapperClassName="mt-auto"
          onClick={() => {
            if (pickedCentre !== undefined) {
              void onSubmitAction({ type: 'drunk_swap', centreIndex: pickedCentre });
            }
          }}
        >
          {pickedCentre !== undefined
            ? t('night.drunk.ctaSwap', { num: pickedCentre + 1 })
            : t('night.drunk.ctaChoose')}
        </Button>
      </>
    );
  };

  if (activeRole === 'doppelganger') {
    const copiedInfo = knowledge?.doppelgangerCopied;
    const copiedRole = night.copiedRole ?? copiedInfo?.copiedRole ?? null;

    if (!copiedRole || !copiedInfo) {
      const targetId = selectedPlayers[0];
      const canSubmit = Boolean(targetId) && !submitting;
      return (
        <>
          <NightHeaderCard
            variant="active"
            role="doppelganger"
            step={step}
            total={total}
            description={t('night.doppelganger.desc')}
            secondsRemaining={secondsRemaining}
          />

          <PlayerSelectGrid
            players={sortedPlayers}
            myPlayerId={myPlayerId}
            selectedIds={selectedPlayers}
            onTogglePlayer={toggleSinglePlayer}
            maxSelect={1}
            disabled={submitting}
            headerLabel={t('night.seer.choice1')}
            statusText={
              selectedPlayers.length > 0
                ? formatSelectedCount(t, selectedPlayers.length)
                : t('night.doppelganger.ctaChoose')
            }
          />

          <Button
            variant={canSubmit ? 'primary' : 'disabled'}
            disabled={!canSubmit}
            hintText={t('night.doppelganger.ctaCopyHint')}
            wrapperClassName="mt-auto"
            onClick={() => {
              if (targetId) {
                void onSubmitAction({ type: 'doppelganger_copy', targetPlayerId: targetId });
              }
            }}
          >
            {targetId
              ? t('night.doppelganger.ctaCopy', { name: getName(targetId) })
              : t('night.doppelganger.ctaChoose')}
          </Button>
        </>
      );
    }

    const copiedRoleName = getRoleName(locale, copiedRole);
    const targetName = getName(copiedInfo.targetId);

    // Immediate active copied role (Seer / Robber / Troublemaker / Drunk):
    // either show the "Continue as {Role}" card first, or transition seamlessly into that role's UI.
    if (
      copiedRole === 'seer' ||
      copiedRole === 'robber' ||
      copiedRole === 'troublemaker' ||
      copiedRole === 'drunk'
    ) {
      if (night.doppelgangerActionRequired && !doppelgangerContinued) {
        return (
          <>
            <NightHeaderCard
              variant="active"
              role="doppelganger"
              step={step}
              total={total}
              description={t('night.doppelganger.copiedActive', {
                name: targetName,
                role: copiedRoleName,
              })}
              secondsRemaining={secondsRemaining}
            />

            <NightCardComparison
              leftVariant="revealed"
              leftRole={copiedRole}
              leftCaption={t('night.cards.you')}
              rightVariant="revealed"
              rightRole={copiedRole}
              rightCaption={targetName}
              icon="copy"
            />

            <Button
              variant="primary"
              onClick={() => {
                setSelectedPlayers([]);
                setSelectedCentre([]);
                setDoppelgangerContinued(true);
              }}
              hintText={t('night.doppelganger.ctaActiveHint', { role: copiedRoleName })}
              wrapperClassName="mt-auto"
            >
              {t('night.doppelganger.ctaActive', { role: copiedRoleName })}
            </Button>
          </>
        );
      }

      return renderActionSubRole(copiedRole, true);
    }

    // Passive or later-waking copied role (Werewolf, Minion, Mason, Insomniac, Villager, Hunter, Tanner)
    return (
      <>
        <NightHeaderCard
          variant="active"
          role="doppelganger"
          step={step}
          total={total}
          description={t('night.doppelganger.copiedPassive', {
            name: targetName,
            role: copiedRoleName,
          })}
          secondsRemaining={secondsRemaining}
        />

        <NightCardComparison
          leftVariant="revealed"
          leftRole={copiedRole}
          leftCaption={t('night.cards.you')}
          rightVariant="revealed"
          rightRole={copiedRole}
          rightCaption={targetName}
          icon="copy"
          fill={copiedRole !== 'minion'}
        />

        {copiedRole === 'minion' && renderMinionWolvesSection(knowledge?.seenWerewolves ?? [])}

        <HideScreenCta onHideScreen={onHideScreen} />
      </>
    );
  }

  if (activeRole === 'werewolf') {
    const fellowIds = knowledge?.fellowWerewolves ?? [];
    const fellowWolves = fellowIds
      .map((id) => playerMap.get(id))
      .filter((p): p is PublicPlayerView => Boolean(p));

    if (fellowWolves.length > 0) {
      return (
        <>
          <NightHeaderCard
            variant="active"
            role="werewolf"
            step={step}
            total={total}
            description={t('night.werewolf.desc')}
            secondsRemaining={secondsRemaining}
          />

          <div className="w-full flex flex-col gap-[8px]">
            <NightRevealHeader
              left={t('night.werewolf.header')}
              right={formatRevealCount(locale, t, fellowWolves.length)}
            />
            <div className="flex flex-col gap-[10px] w-full">
              {fellowWolves.map((wolf) => (
                <NightAllyCard key={wolf.id} player={wolf} role="werewolf" />
              ))}
            </div>
          </div>

          <HideScreenCta onHideScreen={onHideScreen} />
        </>
      );
    }

    // Lone Werewolf
    const peeked = knowledge?.peekedCentre?.[0];
    if (peeked) {
      return (
        <>
          <NightHeaderCard
            variant="active"
            role="werewolf"
            step={step}
            total={total}
            title={t('night.werewolf.loneTitle')}
            description={t('night.werewolf.loneRevealed', {
              num: peeked.centreIndex + 1,
              role: getRoleName(locale, peeked.role),
            })}
            secondsRemaining={secondsRemaining}
          />

          <div className="flex-1 w-full flex items-center justify-center">
            <GameCard
              variant="revealed"
              size="compact"
              role={peeked.role}
              caption={t('night.cards.cardNumber', { num: peeked.centreIndex + 1 })}
              captionHighlight
            />
          </div>

          <HideScreenCta onHideScreen={onHideScreen} />
        </>
      );
    }

    if (night.actionDone) {
      return (
        <>
          <NightHeaderCard
            variant="active"
            role="werewolf"
            step={step}
            total={total}
            title={t('night.werewolf.loneTitle')}
            description={t('night.werewolf.loneDesc')}
            secondsRemaining={secondsRemaining}
          />
          <HideScreenCta onHideScreen={onHideScreen} />
        </>
      );
    }

    const pickedCentre = selectedCentre[0];
    const canPeek = pickedCentre !== undefined && !submitting;

    return (
      <>
        <NightHeaderCard
          variant="active"
          role="werewolf"
          step={step}
          total={total}
          title={t('night.werewolf.loneTitle')}
          description={t('night.werewolf.loneDesc')}
          secondsRemaining={secondsRemaining}
        />

        <NightCentreCardsPicker
          selectedIndices={selectedCentre}
          onToggleIndex={toggleSingleCentre}
          disabled={submitting}
          statusText={pickedCentre !== undefined ? t('night.cards.selected1') : undefined}
          footerHint={pickedCentre === undefined ? t('night.cards.sectionHint') : undefined}
        />

        <div className="mt-auto w-full flex flex-col items-center gap-[6px]">
          <div className="w-full flex flex-col gap-[8px]">
            <Button
              variant={canPeek ? 'primary' : 'disabled'}
              disabled={!canPeek}
              onClick={() => {
                if (pickedCentre !== undefined) {
                  void onSubmitAction({ type: 'werewolf_peek', centreIndex: pickedCentre });
                }
              }}
            >
              {pickedCentre !== undefined
                ? t('night.werewolf.ctaPeek', { num: pickedCentre + 1 })
                : t('night.werewolf.ctaChoose')}
            </Button>
            <Button
              variant="accent"
              disabled={submitting}
              onClick={() => void onSubmitAction({ type: 'skip' })}
            >
              {t('night.cta.skip')}
            </Button>
          </div>
          <p className="w-full text-center text-[12px] leading-[18px] text-[var(--color-contents-secondary)]">
            {t('night.cta.hint')}
          </p>
        </div>
      </>
    );
  }

  if (activeRole === 'minion') {
    return (
      <>
        <NightHeaderCard
          variant="active"
          role="minion"
          step={step}
          total={total}
          description={t('night.minion.desc')}
          secondsRemaining={secondsRemaining}
        />

        {renderMinionWolvesSection(knowledge?.seenWerewolves ?? [])}

        <HideScreenCta onHideScreen={onHideScreen} />
      </>
    );
  }

  if (activeRole === 'mason') {
    const fellowMasons = (knowledge?.fellowMasons ?? [])
      .map((id) => playerMap.get(id))
      .filter((p): p is PublicPlayerView => Boolean(p));

    return (
      <>
        <NightHeaderCard
          variant="active"
          role="mason"
          step={step}
          total={total}
          description={t('night.mason.desc')}
          secondsRemaining={secondsRemaining}
        />

        <div className="w-full flex flex-col gap-[8px]">
          <NightRevealHeader
            left={t('night.mason.section')}
            right={
              fellowMasons.length > 0
                ? formatRevealCount(locale, t, fellowMasons.length)
                : t('night.cards.none')
            }
          />

          {fellowMasons.length > 0 ? (
            <div className="flex flex-col gap-[10px] w-full">
              {fellowMasons.map((mason) => (
                <NightAllyCard key={mason.id} player={mason} role="mason" />
              ))}
            </div>
          ) : (
            <p className="text-[14px] leading-[21px] font-normal text-[var(--color-contents-primary)]">
              {t('night.mason.lone')}
            </p>
          )}
        </div>

        <HideScreenCta onHideScreen={onHideScreen} />
      </>
    );
  }

  if (activeRole === 'insomniac') {
    const isDoppelgangerInsomniac = night.copiedRole === 'insomniac';
    const currentCard = knowledge?.insomniacRole ?? (isDoppelgangerInsomniac ? 'doppelganger' : 'insomniac');
    const unchanged = isDoppelgangerInsomniac
      ? currentCard === 'doppelganger'
      : currentCard === 'insomniac';
    const displayRole: RoleId =
      unchanged && isDoppelgangerInsomniac ? 'insomniac' : currentCard;
    const displayRoleName = getRoleName(locale, displayRole);

    return (
      <>
        <NightHeaderCard
          variant="active"
          role="insomniac"
          step={step}
          total={total}
          description={
            unchanged
              ? t('night.insomniac.unchanged', { role: displayRoleName })
              : t('night.insomniac.changed', { role: displayRoleName })
          }
          secondsRemaining={secondsRemaining}
        />

        <div className="flex-1 w-full flex items-center justify-center">
          <GameCard
            variant="revealed"
            size="compact"
            role={currentCard}
            caption={t('night.cards.you')}
            captionHighlight
          />
        </div>

        <HideScreenCta onHideScreen={onHideScreen} />
      </>
    );
  }

  if (
    activeRole === 'seer' ||
    activeRole === 'robber' ||
    activeRole === 'troublemaker' ||
    activeRole === 'drunk'
  ) {
    return renderActionSubRole(activeRole, false);
  }

  return null;
}
