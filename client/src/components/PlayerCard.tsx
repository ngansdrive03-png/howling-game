import { AVATAR_ASSETS } from '@/assets';
import { useLanguage } from '@/hooks/useLanguage';
import type { PublicPlayerView } from '@shared/types';

export type PlayerCardStatusTone = 'ready' | 'not_ready' | 'left';

export interface PlayerCardProps {
  player: PublicPlayerView;
  isMe?: boolean;
  hostLeft?: boolean;
  variant?: 'compact' | 'expanded';
  statusText?: string;
  className?: string;
}

/**
 * 2-column Lobby player card (`Player Status`) with avatar, truncated nickname,
 * accessible status dot, and explicit status subtitle (`Host · You`, `Host · Left`,
 * `Ready · You`, `Ready`, `Not ready`, etc.). Never relies on dot color alone.
 */
export function PlayerCard({
  player,
  isMe = false,
  hostLeft = false,
  variant = 'compact',
  statusText,
  className = '',
}: PlayerCardProps) {
  const { t } = useLanguage();

  const isHostClosed = player.isHost && hostLeft;
  const isAway = !isHostClosed && !player.connected;
  const isReady = !isHostClosed && player.connected && (player.isHost || player.ready);

  const tone: PlayerCardStatusTone = isHostClosed
    ? 'left'
    : isReady
      ? 'ready'
      : 'not_ready';

  let subtitle = statusText;
  if (!subtitle) {
    if (isHostClosed) {
      subtitle = t('lobby.status.hostLeft');
    } else if (isAway) {
      subtitle = t('lobby.status.away');
    } else if (player.isHost && isMe) {
      subtitle = t('lobby.status.hostYou');
    } else if (player.isHost) {
      subtitle = t('lobby.status.host');
    } else if (isReady && isMe) {
      subtitle = t('lobby.status.readyYou');
    } else if (isReady) {
      subtitle = t('lobby.status.ready');
    } else if (isMe) {
      subtitle = `${t('lobby.status.notReady')} · ${t('lobby.status.you')}`;
    } else {
      subtitle = t('lobby.status.notReady');
    }
  }

  const dotColorClass =
    tone === 'ready'
      ? 'bg-[var(--color-input-ready-status-ready)]'
      : tone === 'left'
        ? 'bg-[var(--color-status-error)]'
        : 'bg-[var(--color-input-ready-status-away)]';

  return (
    <div
      className={`relative bg-[var(--color-input-bg)] border border-[var(--color-input-border-default)] rounded-[var(--radius-12)] pl-[10px] pr-[5px] py-[8px] min-h-[68px] flex items-center gap-[9px] min-w-0 ${className}`}
    >
      <img
        src={AVATAR_ASSETS[player.avatar]}
        alt=""
        aria-hidden="true"
        width={50}
        height={50}
        className={`w-[50px] h-[50px] rounded-full shrink-0 ${
          isHostClosed || isAway ? 'opacity-60' : ''
        }`}
      />

      <div className="flex-1 min-w-0 flex flex-col justify-center">
        <div
          className={`flex items-center justify-between gap-[6px] min-w-0 ${
            variant === 'compact' ? 'pr-[18px]' : ''
          }`}
        >
          <p className="truncate text-[14px] leading-[21px] font-semibold text-[var(--color-input-text-primary)]">
            {player.nickname}
          </p>

          {variant === 'compact' ? (
            <span
              aria-hidden="true"
              className={`absolute top-[14px] right-[12px] w-[7px] h-[7px] rounded-full ${dotColorClass}`}
            />
          ) : (
            <span
              aria-hidden="true"
              className={`w-[22px] h-[22px] rounded-full shrink-0 flex items-center justify-center ${
                tone === 'ready'
                  ? 'bg-[var(--color-icon-success-bg)] text-[var(--color-icon-success-success)]'
                  : tone === 'left'
                    ? 'bg-[#3a1d24] text-[var(--color-status-error)]'
                    : 'bg-[var(--color-icon-pending-bg)] text-[var(--color-icon-pending-pending)]'
              }`}
            >
              {tone === 'ready' ? (
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M20 6L9 17l-5-5" />
                </svg>
              ) : (
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M18 6L6 18" />
                  <path d="M6 6l12 12" />
                </svg>
              )}
            </span>
          )}
        </div>

        <p
          className={`truncate text-[12px] leading-[18px] font-normal ${
            tone === 'left'
              ? 'text-[var(--color-status-error)]'
              : 'text-[var(--color-input-text-secondary)]'
          }`}
        >
          {subtitle}
        </p>
      </div>
    </div>
  );
}
