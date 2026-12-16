import { AVATAR_ASSETS } from '@/assets';
import { useLanguage } from '@/hooks/useLanguage';
import { getAvatarName } from '@shared/i18n/index';
import { AVATAR_IDS } from '@shared/roles';
import type { AvatarId } from '@shared/types';

export interface AvatarPickerProps {
  value: AvatarId;
  onChange: (avatar: AvatarId) => void;
  hintText?: string;
  hideHint?: boolean;
  className?: string;
}

/**
 * 6-avatar selector matching Figma `Choose player avatar`:
 * displays header + live right-aligned selection label, 6 avatar circles with lavender ring,
 * and public-avatar privacy note underneath.
 */
export function AvatarPicker({
  value,
  onChange,
  hintText,
  hideHint = false,
  className = '',
}: AvatarPickerProps) {
  const { locale, t } = useLanguage();
  const selectedName = getAvatarName(locale, value);

  return (
    <div className={`flex flex-col items-start gap-[16px] w-full ${className}`}>
      <div className="flex items-center justify-between gap-2 w-full">
        <span className="text-[14px] leading-[21px] font-medium text-[var(--color-contents-primary)]">
          {t('join.avatarHeader')}
        </span>
        <span className="text-[12px] leading-[18px] font-medium text-[var(--color-contents-select)] text-right shrink-0">
          {t('join.avatarSelected', { avatar: selectedName })}
        </span>
      </div>

      <div
        role="radiogroup"
        aria-label={t('join.avatarHeader')}
        className="grid grid-cols-6 gap-[4px] min-[380px]:gap-[6px] w-full"
      >
        {AVATAR_IDS.map((avatarId) => {
          const isSelected = avatarId === value;
          const label = getAvatarName(locale, avatarId);

          return (
            <button
              key={avatarId}
              type="button"
              role="radio"
              aria-checked={isSelected}
              aria-label={label}
              onClick={() => onChange(avatarId)}
              className="flex flex-col items-center gap-[8px] pt-[4px] pb-[2px] min-h-[44px] cursor-pointer group focus-visible:rounded-[var(--radius-12)]"
            >
              <span
                className={`w-[44px] h-[44px] min-[380px]:w-[48px] min-[380px]:h-[48px] rounded-full overflow-hidden flex items-center justify-center transition-all ${
                  isSelected
                    ? 'ring-2 ring-[var(--color-avatar-border-select)]'
                    : 'group-hover:ring-1 group-hover:ring-[var(--color-border-select)]/60'
                }`}
              >
                <img
                  src={AVATAR_ASSETS[avatarId]}
                  alt=""
                  aria-hidden="true"
                  width={50}
                  height={50}
                  className="w-full h-full object-cover"
                />
              </span>
              <span
                className={`w-full text-center text-[13px] sm:text-[14px] leading-[21px] font-medium truncate transition-colors ${
                  isSelected
                    ? 'text-[var(--color-contents-select)]'
                    : 'text-[var(--color-contents-secondary)] group-hover:text-[var(--color-contents-primary)]'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>

      {!hideHint && (
        <p className="w-full text-[12px] leading-[18px] font-normal text-[var(--color-contents-secondary)]">
          {hintText ?? t('join.avatarHint')}
        </p>
      )}
    </div>
  );
}
