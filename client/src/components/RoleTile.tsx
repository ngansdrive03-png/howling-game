import { ROLE_ASSETS } from '@/assets';
import { useLanguage } from '@/hooks/useLanguage';
import { getRoleName } from '@shared/i18n/index';
import type { RoleId } from '@shared/types';

export type RoleTileAction = 'edit' | 'add' | 'hide';

export interface RoleTileRoleProps {
  role: RoleId;
  count: number;
  dimmed?: boolean;
  action?: never;
  onClick?: never;
  label?: never;
  disabled?: never;
  className?: string;
}

export interface RoleTileActionProps {
  action: RoleTileAction;
  onClick: () => void;
  label?: string;
  disabled?: boolean;
  role?: never;
  count?: never;
  dimmed?: never;
  className?: string;
}

export type RoleTileProps = RoleTileRoleProps | RoleTileActionProps;

/**
 * 3-column Lobby role setup tile (`Role/Setup tile`) showing the role icon medallion,
 * role name (graceful 2-line wrap on narrow screens), and `× N` count — or action tile
 * mode (`+ Edit roles`, `+ Add roles`, `Hide extra roles`).
 */
export function RoleTile(props: RoleTileProps) {
  const { locale, t } = useLanguage();

  if (props.action) {
    const { action, onClick, label, disabled = false, className = '' } = props;
    const resolvedLabel =
      label ??
      (action === 'edit'
        ? t('lobby.roles.edit')
        : action === 'add'
          ? t('lobby.roles.add')
          : t('lobby.roles.hide'));

    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={`w-full min-h-[117px] bg-[var(--color-input-bg)] border border-[var(--color-input-border-default)] rounded-[var(--radius-12)] pt-[12px] pb-[10px] px-[8px] flex flex-col items-center justify-center gap-[10px] text-center transition-colors ${
          disabled
            ? 'opacity-50 cursor-not-allowed'
            : 'cursor-pointer hover:border-[var(--color-border-select)]/60 active:scale-[0.99]'
        } ${className}`}
      >
        <span
          aria-hidden="true"
          className="w-[24px] h-[24px] flex items-center justify-center text-[var(--color-input-text-secondary)]"
        >
          {action === 'hide' ? (
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M18 6L6 18" />
              <path d="M6 6l12 12" />
            </svg>
          ) : action === 'edit' ? (
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
            </svg>
          ) : (
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 5v14" />
              <path d="M5 12h14" />
            </svg>
          )}
        </span>
        <span className="text-[12px] leading-[18px] font-medium text-[var(--color-input-text-secondary)] break-words">
          {resolvedLabel}
        </span>
      </button>
    );
  }

  const { role, count, dimmed = false, className = '' } = props;
  const roleName = getRoleName(locale, role);
  const isMuted = dimmed || count === 0;

  return (
    <div
      className={`w-full min-h-[117px] bg-[var(--color-input-bg)] border border-[var(--color-input-border-default)] rounded-[var(--radius-12)] pt-[12px] pb-[10px] px-[6px] flex flex-col items-center justify-center gap-[8px] transition-opacity ${
        isMuted ? 'opacity-65' : ''
      } ${className}`}
    >
      <img
        src={ROLE_ASSETS[role]}
        alt=""
        aria-hidden="true"
        width={48}
        height={48}
        className="w-[48px] h-[48px] shrink-0"
      />
      <div className="flex flex-col items-center justify-center gap-[2px] w-full min-w-0">
        <span className="w-full text-center text-[12px] leading-[16px] font-medium text-[var(--color-contents-primary)] break-words">
          {roleName}
        </span>
        <span className="text-[11px] leading-[16.5px] font-normal tabular-nums text-[var(--color-contents-secondary)] text-center">
          × {count}
        </span>
      </div>
    </div>
  );
}
