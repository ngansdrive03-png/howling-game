import { AVATAR_ASSETS } from '@/assets';
import { VoterStack } from '@/components/VoterStack';
import { useLanguage } from '@/hooks/useLanguage';
import type { PublicPlayerView } from '@shared/types';

export interface PlayerSelectGridProps {
  players: PublicPlayerView[];
  myPlayerId: string;
  selectedIds: string[];
  onTogglePlayer: (playerId: string) => void;
  maxSelect?: number;
  allowSelf?: boolean;
  disabled?: boolean;
  headerLabel?: string;
  statusText?: string;
  selectedTag?: string;
  showChooseLabel?: boolean;
  className?: string;
  /** Open voting: who has voted for each player, keyed by target id. */
  votersByTarget?: Record<string, PublicPlayerView[]>;
}

/**
 * 2-column selectable player grid (`Player Selection`) reused across Night actions
 * (Doppelganger, Seer, Robber, Troublemaker) and Voting.
 * Disables self selection by default (`You` / `Bạn`) and highlights selected cards
 * with lavender border, selection tag (`Selected` / `Your vote`), and radio indicator.
 */
export function PlayerSelectGrid({
  players,
  myPlayerId,
  selectedIds,
  onTogglePlayer,
  maxSelect = 1,
  allowSelf = false,
  disabled = false,
  headerLabel,
  statusText,
  selectedTag,
  showChooseLabel = false,
  className = '',
  votersByTarget,
}: PlayerSelectGridProps) {
  const { t } = useLanguage();

  const resolvedHeader = headerLabel ?? t('night.seer.choice1');
  const resolvedTag = selectedTag ?? t('night.cards.selected');

  let resolvedStatus = statusText;
  if (resolvedStatus === undefined) {
    if (selectedIds.length === 1) {
      resolvedStatus = t('night.cards.selected1');
    } else if (selectedIds.length >= 2) {
      resolvedStatus = t('night.cards.selected2');
    } else if (maxSelect >= 2) {
      resolvedStatus = t('night.troublemaker.ctaChoose');
    } else {
      resolvedStatus = t('night.robber.ctaChoose');
    }
  }

  return (
    <div className={`flex flex-col gap-[8px] w-full ${className}`}>
      <div className="flex items-center justify-between gap-2 w-full">
        <span className="text-[14px] leading-[21px] font-medium text-[var(--color-contents-primary)]">
          {resolvedHeader}
        </span>
        <span className="text-[12px] leading-[18px] font-medium tabular-nums text-[var(--color-contents-secondary)] text-right shrink-0">
          {resolvedStatus}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-[10px] w-full">
        {players.map((player) => {
          const isSelf = player.id === myPlayerId;
          const isUnavailable = !allowSelf && isSelf;
          const isSelected = selectedIds.includes(player.id);
          const voters = votersByTarget?.[player.id];
          // Sits beside the select button, not inside it, so viewing voters never casts a vote
          const voterStack = voters?.length ? (
            <VoterStack targetName={player.nickname} voters={voters} />
          ) : null;

          if (isUnavailable) {
            return (
              <div
                key={player.id}
                className="relative bg-[var(--color-input-bg)] border border-transparent rounded-[var(--radius-12)] flex flex-col min-w-0"
              >
                <div
                  aria-disabled="true"
                  className="px-[12px] py-[10px] min-h-[70px] flex items-center gap-[10px] opacity-75 cursor-not-allowed min-w-0"
                >
                  <img
                    src={AVATAR_ASSETS[player.avatar]}
                    alt=""
                    aria-hidden="true"
                    width={48}
                    height={48}
                    className="w-[48px] h-[48px] rounded-full shrink-0 opacity-75"
                  />
                  <div className="flex-1 min-w-0 min-h-[43px] flex flex-col gap-[4px]">
                    <p className="truncate text-[14px] leading-[21px] font-semibold text-[var(--color-input-text-secondary)]">
                      {player.nickname}
                    </p>
                    {/* Votes take this row; the dimmed card still marks it as yours */}
                    <p
                      className={
                        voterStack
                          ? 'sr-only'
                          : 'truncate text-[12px] leading-[18px] font-normal text-[var(--color-input-text-secondary)]'
                      }
                    >
                      {t('night.cards.you')}
                    </p>
                  </div>
                </div>
                {voterStack}
              </div>
            );
          }

          return (
            <div
              key={player.id}
              className={`relative bg-[var(--color-input-bg)] border rounded-[var(--radius-12)] flex flex-col min-w-0 transition-colors ${
                isSelected
                  ? 'border-[var(--color-input-border-select)]'
                  : 'border-[var(--color-input-border-default)] hover:border-[var(--color-border-select)]/60'
              }`}
            >
              <button
                type="button"
                onClick={() => onTogglePlayer(player.id)}
                disabled={disabled}
                aria-pressed={isSelected}
                className={`w-full flex-1 px-[12px] py-[10px] min-h-[70px] flex items-start justify-between gap-[8px] text-left min-w-0 ${
                  disabled ? 'cursor-default opacity-85' : 'cursor-pointer'
                }`}
              >
                <div className="flex items-center gap-[10px] min-w-0 flex-1 my-auto">
                  <img
                    src={AVATAR_ASSETS[player.avatar]}
                    alt=""
                    aria-hidden="true"
                    width={50}
                    height={50}
                    className="w-[50px] h-[50px] rounded-full shrink-0"
                  />
                  {/* Always two rows tall, so the name stays in the top row. The row below holds the votes, or a tag */}
                  <div className="flex-1 min-w-0 min-h-[43px] flex flex-col gap-[4px]">
                    <p className="truncate text-[14px] leading-[21px] font-semibold text-[var(--color-input-text-primary)]">
                      {player.nickname}
                    </p>
                    {voterStack ? null : isSelected ? (
                      <span className="truncate text-[12px] leading-[18px] font-semibold text-[var(--color-contents-select)]">
                        {resolvedTag}
                      </span>
                    ) : showChooseLabel ? (
                      <span className="truncate text-[12px] leading-[18px] font-normal text-[var(--color-input-text-secondary)]">
                        {t('night.cards.choose')}
                      </span>
                    ) : null}
                  </div>
                </div>

                <span
                  aria-hidden="true"
                  className={`w-[14px] h-[14px] rounded-full shrink-0 flex items-center justify-center border transition-colors ${
                    isSelected
                      ? 'border-[var(--color-border-select)]'
                      : 'border-[var(--color-avatar-border-default)]'
                  }`}
                >
                  {isSelected && (
                    <span className="w-[6px] h-[6px] rounded-full bg-[var(--color-border-select)]" />
                  )}
                </span>
              </button>
              {voterStack}
            </div>
          );
        })}
      </div>
    </div>
  );
}
