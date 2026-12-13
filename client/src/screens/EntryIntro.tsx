import { NavBar } from '@/components/NavBar';
import { useLanguage } from '@/hooks/useLanguage';
import { MAX_PLAYERS } from '@shared/roles';
import type { RoomErrorCode } from '@shared/types';

export interface EntryIntroProps {
  title: string;
  subtitle: string;
  onBack: () => void;
}

/**
 * Shared top navigation (`back`), screen heading, subtitle, and `Invite-only`
 * padlock pill used by `CreateRoomScreen` and `JoinRoomScreen`.
 */
export function EntryIntro({ title, subtitle, onBack }: EntryIntroProps) {
  const { locale, t } = useLanguage();

  return (
    <>
      <NavBar
        variant="back"
        onBack={onBack}
        backLabel={locale === 'vi' ? 'Quay lại' : 'Back'}
      />

      <div className="px-[25px] flex flex-col items-start gap-[22px] w-full">
        <div className="flex flex-col items-start gap-[12px] w-full">
          <h1 className="font-serif-display text-[34px] leading-[42.5px] font-medium text-[var(--color-contents-primary)] w-full">
            {title}
          </h1>
          <p className="text-[16px] leading-[24px] font-normal text-[var(--color-contents-secondary)] w-full">
            {subtitle}
          </p>
        </div>

        <span className="inline-flex items-center gap-[4px] px-[10px] py-[6px] rounded-[var(--radius-16)] bg-[var(--color-tag-bg)] text-[var(--color-tag-label)] text-[12px] leading-[18px] font-medium">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="shrink-0 text-[var(--color-tag-icon)]"
          >
            <rect x="5" y="11" width="14" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
          <span>{t('nav.inviteOnly')}</span>
        </span>
      </div>
    </>
  );
}

export type EntryCodeError = Extract<RoomErrorCode, 'wrong_code' | 'room_full' | 'game_started'>;
export type EntryNicknameError = Extract<RoomErrorCode, 'empty_nickname' | 'dup_nickname'>;

export function isCodeError(code: string | null | undefined): code is EntryCodeError {
  return code === 'wrong_code' || code === 'room_full' || code === 'game_started';
}

export function isNicknameError(code: string | null | undefined): code is EntryNicknameError {
  return code === 'empty_nickname' || code === 'dup_nickname';
}

export function formatEntryErrorMessage(
  code: string | null | undefined,
  t: ReturnType<typeof useLanguage>['t'],
): string | undefined {
  switch (code) {
    case 'empty_nickname':
      return t('error.emptyNickname');
    case 'dup_nickname':
      return t('error.dupNickname');
    case 'wrong_code':
      return t('error.wrongCode');
    case 'room_full':
      return t('error.roomFull', { max: MAX_PLAYERS });
    case 'game_started':
      return t('error.gameStarted');
    default:
      return undefined;
  }
}
