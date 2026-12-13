import { LOGO_MOON_ASSET } from '@/assets';
import { useLanguage } from '@/hooks/useLanguage';
import type { Locale } from '@shared/types';

export type NavBarVariant = 'home' | 'back' | 'roomCode' | 'leave';

export interface NavBarProps {
  variant: NavBarVariant;
  roomCode?: string;
  onBack?: () => void;
  onLeave?: () => void;
  locale?: Locale;
  onLocaleChange?: (locale: Locale) => void;
  backLabel?: string;
  leaveLabel?: string;
  className?: string;
}

/**
 * Top navigation bar (`78px` tall) matching Figma `Nav Bar`:
 * `home` (EN | VI switcher), `back` (circular back arrow),
 * `roomCode` (non-interactive dimmed code badge), and `leave` (interactive exit pill).
 */
export function NavBar({
  variant,
  roomCode,
  onBack,
  onLeave,
  locale: localeProp,
  onLocaleChange,
  backLabel = 'Back',
  leaveLabel,
  className = '',
}: NavBarProps) {
  const { locale: contextLocale, setLocale, t } = useLanguage();
  const activeLocale = localeProp ?? contextLocale;

  const handleSelectLocale = (next: Locale) => {
    if (onLocaleChange) {
      onLocaleChange(next);
    } else {
      setLocale(next);
    }
  };

  return (
    <header
      className={`h-[78px] w-full flex items-center justify-between px-[25px] bg-[var(--color-background-primary)] shrink-0 ${className}`}
    >
      <div className="flex items-center gap-[9px] select-none" aria-label="Howling">
        <img
          src={LOGO_MOON_ASSET}
          alt=""
          aria-hidden="true"
          width={24}
          height={24}
          className="w-[24px] h-[24px] shrink-0"
        />
        <span className="font-sc-display text-[16px] leading-[24px] font-normal text-[var(--primitive-ink)] tracking-[0.02em]">
          HOWLING
        </span>
      </div>

      {variant === 'home' && (
        <div
          role="group"
          aria-label="Language"
          className="flex items-center justify-end gap-[8px]"
        >
          {(['en', 'vi'] as const).map((code) => {
            const isActive = activeLocale === code;
            const hitAreaEdgeClass =
              code === 'en' ? 'after:right-[-3px]' : 'after:left-[-3px]';

            return (
              <button
                key={code}
                type="button"
                onClick={() => handleSelectLocale(code)}
                aria-pressed={isActive}
                className={`relative min-w-[27px] h-[25px] px-[6px] py-[2px] rounded-[4px] text-[14px] leading-[21px] font-normal text-center cursor-pointer transition-colors after:content-[''] after:absolute after:top-1/2 after:-translate-y-1/2 after:w-[44px] after:h-[44px] ${hitAreaEdgeClass} ${
                  isActive
                    ? 'bg-[var(--color-button-accent-bg)] text-[var(--color-button-accent-label)]'
                    : 'bg-transparent text-[var(--color-contents-secondary)] hover:text-[var(--color-contents-primary)]'
                }`}
              >
                {code.toUpperCase()}
              </button>
            );
          })}
        </div>
      )}

      {variant === 'back' && (
        <button
          type="button"
          onClick={onBack}
          aria-label={backLabel}
          className="touch-target w-[38px] h-[38px] rounded-[var(--radius-24)] bg-[var(--color-button-accent-bg)] text-[var(--color-button-accent-label)] flex items-center justify-center cursor-pointer transition-all hover:brightness-110 active:scale-95"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M19 12H5" />
            <path d="M12 19l-7-7 7-7" />
          </svg>
        </button>
      )}

      {variant === 'roomCode' && (
        <span
          aria-label={roomCode ? `Room code ${roomCode}` : undefined}
          className="h-[32px] px-[10px] rounded-[4px] bg-[var(--color-button-disable-bg)] text-[var(--color-button-disable-label)] flex items-center justify-center text-[16px] leading-[24px] font-normal tracking-[0.04em] uppercase tabular-nums select-none cursor-default"
        >
          {roomCode ?? ''}
        </span>
      )}

      {variant === 'leave' && (
        <button
          type="button"
          onClick={onLeave}
          className="touch-target h-[32px] min-w-[60px] px-[10px] rounded-[4px] bg-[var(--color-button-accent-bg)] text-[var(--color-button-accent-label)] flex items-center justify-center text-[16px] leading-[24px] font-normal cursor-pointer transition-all hover:brightness-110 active:scale-95"
        >
          {leaveLabel ?? t('nav.leave')}
        </button>
      )}
    </header>
  );
}
