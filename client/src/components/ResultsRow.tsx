import { AVATAR_ASSETS, ROLE_ASSETS } from '@/assets';
import { useLanguage } from '@/hooks/useLanguage';
import { formatVotes, getRoleName } from '@shared/i18n/index';
import type { PublicPlayerView, RoleId } from '@shared/types';

export interface ResultsRowProps {
  player: PublicPlayerView;
  isMe?: boolean;
  finalRole: RoleId;
  votesReceived: number;
  votedForName?: string;
  eliminated?: boolean;
  className?: string;
}

/**
 * Results player breakdown row (`Player Row`) showing avatar, `{name}` (`· You`),
 * final role icon + name, vote count received, who they voted for, and gold accent
 * highlight when eliminated.
 */
export function ResultsRow({
  player,
  isMe = false,
  finalRole,
  votesReceived,
  votedForName,
  eliminated = false,
  className = '',
}: ResultsRowProps) {
  const { locale, t } = useLanguage();
  const displayName = isMe
    ? t('results.playerYou', { name: player.nickname })
    : player.nickname;
  const roleName = getRoleName(locale, finalRole);
  const votesLabel = formatVotes(locale, votesReceived);

  return (
    <div
      className={`w-full bg-[var(--color-surface-primary)] border rounded-[var(--radius-12)] p-[10px] flex items-center gap-[10px] ${
        eliminated ? 'border-[var(--primitive-gold)]' : 'border-[var(--color-border-primary)]'
      } ${className}`}
    >
      <img
        src={AVATAR_ASSETS[player.avatar]}
        alt=""
        aria-hidden="true"
        width={48}
        height={48}
        className="w-[48px] h-[48px] rounded-full shrink-0"
      />

      <div className="flex-1 min-w-0 flex flex-col gap-[2px]">
        <div className="flex items-center justify-between gap-[8px] w-full">
          <p className="truncate text-[14px] leading-[21px] font-medium text-[var(--color-contents-primary)]">
            {displayName}
          </p>
          <span
            className={`shrink-0 text-[14px] leading-[21px] font-medium tabular-nums text-right ${
              eliminated ? 'text-[var(--color-contents-accent)]' : 'text-[var(--color-contents-primary)]'
            }`}
          >
            {votesLabel}
          </span>
        </div>

        <div className="flex items-center justify-between gap-[8px] w-full">
          <div className="flex items-center gap-[4px] min-w-0">
            <img
              src={ROLE_ASSETS[finalRole]}
              alt=""
              aria-hidden="true"
              width={24}
              height={24}
              className="w-[24px] h-[24px] shrink-0"
            />
            <span
              className={`truncate text-[14px] leading-[21px] font-medium ${
                eliminated
                  ? 'text-[var(--color-contents-accent)]'
                  : 'text-[var(--color-contents-secondary)]'
              }`}
            >
              {roleName}
            </span>
          </div>

          {votedForName && (
            <span className="truncate text-[11px] leading-[16.5px] font-medium text-[var(--color-contents-secondary)] text-right shrink-0 max-w-[48%]">
              {t('results.playerVoted', { name: votedForName })}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
