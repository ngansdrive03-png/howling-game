import { LOGO_MOON_ASSET, ROLE_ASSETS } from '@/assets';
import { useLanguage } from '@/hooks/useLanguage';
import { getRoleName } from '@shared/i18n/index';
import type { RoleId } from '@shared/types';

export interface NightHeaderCardActiveProps {
  variant: 'active';
  role: RoleId;
  step: number;
  total: number;
  description: string;
  secondsRemaining: number;
  eyebrow?: string;
  title?: string;
  className?: string;
}

export interface NightHeaderCardHiddenProps {
  variant: 'hidden' | 'wait';
  secondsRemaining: number;
  subtitle?: string;
  className?: string;
}

export type NightHeaderCardProps = NightHeaderCardActiveProps | NightHeaderCardHiddenProps;

/**
 * Night phase header/card container matching Figma `Private action`:
 * - `active`: role icon, gold `YOUR TURN · STEP {n} OF {total}`, Bona Nova SC role title,
 *   action description, and `32px` / `14px` countdown box.
 * - `hidden` / `wait`: Howling moon card-back (`by XG`) with centered `32px` / `14px` countdown box.
 */
export function NightHeaderCard(props: NightHeaderCardProps) {
  const { locale, t } = useLanguage();
  const displaySeconds = Math.max(0, Math.ceil(props.secondsRemaining));

  if (props.variant !== 'active') {
    const { subtitle, className = '' } = props;
    return (
      <section
        aria-live="polite"
        className={`w-full max-w-[330px] h-[330px] mx-auto bg-[var(--color-background-primary)] border border-[var(--color-border-primary)] rounded-[20px] py-[20px] px-[18px] flex flex-col items-center justify-center gap-[20px] ${className}`}
      >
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
          <span className="font-serif-display text-[12px] leading-[18px] font-normal text-[var(--color-role-inner)] text-center">
            by XG
          </span>
        </div>

        <div className="flex flex-col items-center gap-[12px]">
          <div className="w-[72px] h-[72px] bg-[var(--color-background-primary)] border border-[var(--color-border-primary)] rounded-[12px] flex flex-col items-center justify-center text-center px-[8px] py-[8px]">
            <span className="font-serif-display font-medium text-[32px] leading-[32px] tabular-nums text-[var(--color-contents-select)]">
              {displaySeconds}
            </span>
            <span className="text-[14px] leading-[16px] font-normal text-[var(--color-contents-secondary)]">
              {t('night.shared.countdownUnit')}
            </span>
          </div>
          {subtitle && (
            <p className="text-[13px] leading-[19px] font-normal text-[var(--color-contents-secondary)] text-center">
              {subtitle}
            </p>
          )}
        </div>
      </section>
    );
  }

  const { role, step, total, description, eyebrow, title, className = '' } = props;
  const resolvedEyebrow = eyebrow ?? t('night.shared.eyebrow', { step, total });
  const resolvedTitle = title ?? getRoleName(locale, role);

  return (
    <section
      className={`w-full bg-[var(--color-background-primary)] border border-[var(--color-border-primary)] rounded-[20px] pt-[20px] pb-[25px] px-[18px] flex flex-col gap-[15px] ${className}`}
    >
      <div className="flex items-center gap-[16px] w-full">
        <img
          src={ROLE_ASSETS[role]}
          alt=""
          aria-hidden="true"
          width={64}
          height={64}
          className="w-[64px] h-[64px] shrink-0"
        />
        <div className="flex-1 min-w-0 flex flex-col gap-[4px]">
          <span className="text-[14px] leading-[21px] font-medium text-[var(--color-contents-accent)] uppercase">
            {resolvedEyebrow}
          </span>
          <h2 className="font-sc-display text-[28px] leading-[35px] font-normal text-[var(--color-contents-primary)] break-words">
            {resolvedTitle}
          </h2>
        </div>
      </div>

      <div className="flex items-center gap-[12px] w-full">
        <p className="flex-1 min-w-0 text-[14px] leading-[21px] font-normal text-[var(--color-contents-primary)]">
          {description}
        </p>

        <div className="min-w-[68px] h-[68px] shrink-0 bg-[var(--color-background-primary)] border border-[var(--color-border-primary)] rounded-[10px] px-[10px] py-[8px] flex flex-col items-center justify-center text-center">
          <span className="font-serif-display font-medium text-[32px] leading-[32px] tabular-nums text-[var(--color-contents-select)]">
            {displaySeconds}
          </span>
          <span className="text-[14px] leading-[16px] font-normal text-[var(--color-contents-secondary)]">
            {t('night.shared.countdownUnit')}
          </span>
        </div>
      </div>
    </section>
  );
}
