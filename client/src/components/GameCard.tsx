import { LOGO_MOON_ASSET, ROLE_ASSETS } from '@/assets';
import { useLanguage } from '@/hooks/useLanguage';
import { getRoleName, getTeamBadgeLabel } from '@shared/i18n/index';
import { ROLE_META } from '@shared/roles';
import type { RoleId } from '@shared/types';

export type GameCardVariant = 'faceDown' | 'selected' | 'revealed';
export type GameCardSize = 'compact' | 'hero';

export interface GameCardProps {
  variant: GameCardVariant;
  size?: GameCardSize;
  role?: RoleId;
  showCredit?: boolean;
  showTeam?: boolean;
  eyebrow?: string;
  caption?: string;
  captionHighlight?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

/**
 * Tarot-style game card matching Figma `_Card-facedown` / `Card` (`compact`)
 * and `Private role card` (`hero`). Supports `faceDown`, `selected`, and `revealed`
 * states with optional caption underneath (`Card 1`, `Old role`, `New role`, `You`, player name).
 */
export function GameCard({
  variant,
  size = 'compact',
  role,
  showCredit,
  showTeam,
  eyebrow,
  caption,
  captionHighlight,
  onClick,
  disabled = false,
  ariaLabel,
  className = '',
}: GameCardProps) {
  const { locale, t } = useLanguage();
  const isInteractive = Boolean(onClick) && !disabled;
  const isSelected = variant === 'selected';
  const isRevealed = variant === 'revealed' && Boolean(role);
  const resolvedCaptionHighlight = captionHighlight ?? isSelected;
  const resolvedShowCredit = showCredit ?? size === 'hero';
  const resolvedShowTeam = showTeam ?? size === 'hero';

  const cardSurface =
    size === 'hero'
      ? `w-full max-w-[312px] bg-[var(--color-input-bg)] border rounded-[var(--radius-24)] p-[10px] ${
          isSelected
            ? 'border-[var(--color-border-select)]'
            : 'border-[var(--color-input-border-default)]'
        }`
      : `w-full max-w-[106px] bg-[var(--color-role-medallion)] rounded-[var(--radius-12)] transition-all ${
          isSelected
            ? 'border-2 border-[var(--color-border-select)] p-[5px] -translate-y-0.5 shadow-[0_6px_18px_rgba(198,186,240,0.14)]'
            : isRevealed
              ? 'border border-[var(--color-border-select)] p-[6px]'
              : 'border border-[var(--color-role-outer)] p-[6px]'
        }`;

  const innerFrame =
    size === 'hero'
      ? `w-full min-h-[313px] border border-[var(--color-input-border-default)] rounded-[var(--radius-16)] py-[35px] px-[20px] flex flex-col items-center justify-center ${
          isRevealed ? 'gap-[20px]' : ''
        }`
      : `w-full h-[136px] border rounded-[8px] px-[6px] flex flex-col items-center justify-center gap-[4px] ${
          isSelected || isRevealed
            ? 'border-[var(--color-role-silhouette)]'
            : 'border-[var(--color-border-primary)]'
        }`;

  const renderCardInner = () => {
    if (size === 'hero') {
      if (isRevealed && role) {
        const roleName = getRoleName(locale, role);
        const teamLabel = getTeamBadgeLabel(locale, ROLE_META[role].teamBadge);

        return (
          <div className={innerFrame}>
            <span className="text-[10px] leading-[15px] font-semibold tracking-[0.06em] uppercase text-[var(--color-contents-accent)] text-center">
              {eyebrow ?? t('reveal.eyebrow')}
            </span>

            <div className="flex flex-col items-center gap-[16px] w-full">
              <img
                src={ROLE_ASSETS[role]}
                alt=""
                aria-hidden="true"
                width={128}
                height={128}
                className="w-[128px] h-[128px] shrink-0"
              />
              <div className="flex flex-col items-center gap-[4px] w-full text-center">
                <p className="font-sc-display text-[34px] leading-[42.5px] font-normal text-[var(--color-contents-primary)] break-words w-full">
                  {roleName}
                </p>
                {resolvedShowTeam && (
                  <p className="text-[10px] leading-[15px] font-normal tracking-[0.04em] uppercase text-[var(--color-contents-accent)] w-full">
                    {teamLabel}
                  </p>
                )}
              </div>
            </div>
          </div>
        );
      }

      return (
        <div className={innerFrame}>
          <div className="flex flex-col items-center justify-center gap-[4px]">
            <img
              src={LOGO_MOON_ASSET}
              alt=""
              aria-hidden="true"
              width={64}
              height={64}
              className="w-[64px] h-[64px] shrink-0"
            />
            <span className="font-sc-display text-[34px] leading-[42.5px] font-normal text-[var(--primitive-ink)]">
              HOWLING
            </span>
            {resolvedShowCredit && (
              <span className="font-serif-display text-[12px] leading-[18px] font-normal text-[var(--color-role-inner)] text-center">
                by XG
              </span>
            )}
          </div>
        </div>
      );
    }

    // Compact Night / Centre card
    if (isRevealed && role) {
      const roleName = getRoleName(locale, role);
      const teamLabel = getTeamBadgeLabel(locale, ROLE_META[role].teamBadge);

      return (
        <div className={innerFrame}>
          <img
            src={ROLE_ASSETS[role]}
            alt=""
            aria-hidden="true"
            width={64}
            height={64}
            className="w-[64px] h-[64px] shrink-0"
          />
          <span className="font-sc-display text-[12px] leading-[15px] font-normal text-[var(--primitive-ink)] text-center break-words">
            {roleName}
          </span>
          {resolvedShowTeam && (
            <span className="text-[9px] leading-[12px] font-normal uppercase text-[var(--color-contents-accent)] text-center">
              {teamLabel}
            </span>
          )}
        </div>
      );
    }

    return (
      <div className={innerFrame}>
        <img
          src={LOGO_MOON_ASSET}
          alt=""
          aria-hidden="true"
          width={24}
          height={24}
          className="w-[24px] h-[24px] shrink-0"
        />
        <span
          className={`font-sc-display text-[14px] leading-[21px] font-normal ${
            isSelected ? 'text-[var(--primitive-ink)]' : 'text-[var(--primitive-muted)]'
          }`}
        >
          HOWLING
        </span>
        {resolvedShowCredit && (
          <span className="font-serif-display text-[11px] leading-[14px] font-normal text-[var(--color-role-inner)] text-center">
            by XG
          </span>
        )}
      </div>
    );
  };

  const cardBody = onClick ? (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={isSelected}
      aria-label={ariaLabel ?? caption}
      className={`${cardSurface} ${
        isInteractive ? 'cursor-pointer hover:border-[var(--color-border-select)]/80' : 'cursor-default'
      } ${disabled ? 'opacity-70' : ''}`}
    >
      {renderCardInner()}
    </button>
  ) : (
    <div className={cardSurface}>{renderCardInner()}</div>
  );

  if (!caption) {
    return (
      <div
        className={`inline-flex flex-col items-center ${
          size === 'compact' ? 'w-full max-w-[106px]' : 'w-full'
        } ${className}`}
      >
        {cardBody}
      </div>
    );
  }

  return (
    <div className={`flex flex-col items-center gap-[10px] ${size === 'compact' ? 'w-full max-w-[106px]' : 'w-full'} ${className}`}>
      {cardBody}
      <span
        className={`text-[14px] leading-[21px] text-center break-words ${
          resolvedCaptionHighlight
            ? 'font-semibold text-[var(--color-contents-select)]'
            : 'font-normal text-[var(--color-contents-primary)]'
        }`}
      >
        {caption}
      </span>
    </div>
  );
}
