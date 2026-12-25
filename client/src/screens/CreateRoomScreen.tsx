import { useState, type FormEvent } from 'react';
import { AvatarPicker } from '@/components/AvatarPicker';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import type { SocketErrorState } from '@/hooks/useGameSocket';
import { useLanguage } from '@/hooks/useLanguage';
import { EntryIntro, formatEntryErrorMessage, isNicknameError } from '@/screens/EntryIntro';
import type { AvatarId, RoomAck } from '@shared/types';

export interface CreateRoomScreenProps {
  onBack: () => void;
  onCreateRoom: (nickname: string, avatar: AvatarId) => Promise<RoomAck>;
  serverError: SocketErrorState | null;
  onClearError: () => void;
}

/**
 * Host room-creation screen (`Section 01 · Create game - Host` & `Section 05 · empty-nickname`).
 */
export function CreateRoomScreen({
  onBack,
  onCreateRoom,
  serverError,
  onClearError,
}: CreateRoomScreenProps) {
  const { t } = useLanguage();
  const [nickname, setNickname] = useState('');
  const [avatar, setAvatar] = useState<AvatarId>('wolf');
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const activeError = localError ?? serverError?.code ?? null;
  const nicknameError = isNicknameError(activeError)
    ? formatEntryErrorMessage(activeError, t)
    : undefined;
  const fallbackError =
    activeError && !isNicknameError(activeError)
      ? formatEntryErrorMessage(activeError, t) ?? t('error.emptyNickname')
      : undefined;

  const isActionDisabled = submitting || Boolean(nicknameError);

  const handleNicknameChange = (nextValue: string) => {
    setNickname(nextValue);
    if (localError) {
      setLocalError(null);
    }
    if (serverError) {
      onClearError();
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const trimmedNickname = nickname.trim();
    if (!trimmedNickname) {
      setLocalError('empty_nickname');
      return;
    }

    setLocalError(null);
    onClearError();
    setSubmitting(true);
    try {
      const res = await onCreateRoom(trimmedNickname, avatar);
      if (!res.ok) {
        setLocalError(res.error);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col w-full bg-[var(--color-background-primary)]">
      <EntryIntro
        title={t('create.title')}
        subtitle={t('create.subtitle')}
        onBack={() => {
          setLocalError(null);
          onClearError();
          onBack();
        }}
      />

      <main className="flex-1 px-[20px] pt-[18px] pb-[20px] flex flex-col">
        <form onSubmit={handleSubmit} noValidate className="flex-1 flex flex-col gap-[20px] w-full">
          <div className="flex flex-col gap-[14px] w-full">
            <Input
              label={t('join.nicknameLabel')}
              placeholder={t('create.nicknamePlaceholder')}
              value={nickname}
              onChange={(event) => handleNicknameChange(event.target.value)}
              maxLength={24}
              autoComplete="nickname"
              enterKeyHint="done"
              errorText={nicknameError}
            />

            <AvatarPicker value={avatar} onChange={setAvatar} />
          </div>

          <Button
            type="submit"
            variant={isActionDisabled ? 'disabled' : 'primary'}
            disabled={isActionDisabled}
            hintText={fallbackError ?? t('create.ctaHint')}
            hintVariant={fallbackError ? 'error' : 'default'}
            wrapperClassName="mt-auto"
          >
            {t('home.createRoom')}
          </Button>
        </form>
      </main>
    </div>
  );
}
