import { useEffect, useState, type FormEvent } from 'react';
import { AvatarPicker } from '@/components/AvatarPicker';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import type { SocketErrorState } from '@/hooks/useGameSocket';
import { useLanguage } from '@/hooks/useLanguage';
import {
  EntryIntro,
  formatEntryErrorMessage,
  isCodeError,
  isNicknameError,
} from '@/screens/EntryIntro';
import type { AvatarId, RoomAck } from '@shared/types';

export interface JoinRoomScreenProps {
  initialRoomCode?: string;
  onBack: () => void;
  onJoinRoom: (code: string, nickname: string, avatar: AvatarId) => Promise<RoomAck>;
  serverError: SocketErrorState | null;
  onClearError: () => void;
}

export function normalizeRoomCode(raw: string): string {
  const urlMatch = raw.match(/(?:^|[?&])room=([A-Za-z0-9]+)/i);
  const source = urlMatch ? urlMatch[1] : raw;
  return source
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4);
}

/**
 * Guest room-join screen (`Section 01 · Join game - Guest` & `Section 05 · 5 validation error states`).
 * Auto-fills `?room=CODE` query parameters and routes code vs nickname errors to their matching fields.
 */
export function JoinRoomScreen({
  initialRoomCode = '',
  onBack,
  onJoinRoom,
  serverError,
  onClearError,
}: JoinRoomScreenProps) {
  const { t } = useLanguage();
  const [roomCode, setRoomCode] = useState(() => normalizeRoomCode(initialRoomCode));
  const [nickname, setNickname] = useState('');
  const [avatar, setAvatar] = useState<AvatarId>('wolf');
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const normalized = normalizeRoomCode(initialRoomCode);
    if (normalized) {
      setRoomCode(normalized);
    }
  }, [initialRoomCode]);

  const activeError = localError ?? serverError?.code ?? null;
  const codeError = isCodeError(activeError) ? formatEntryErrorMessage(activeError, t) : undefined;
  const nicknameError = isNicknameError(activeError)
    ? formatEntryErrorMessage(activeError, t)
    : undefined;
  const hasBlockingFieldError =
    Boolean(codeError || nicknameError) &&
    activeError !== 'room_full' &&
    activeError !== 'game_started';
  const isActionDisabled = submitting || hasBlockingFieldError;

  const clearCodeLevelError = () => {
    if (isCodeError(localError)) {
      setLocalError(null);
    }
    if (isCodeError(serverError?.code)) {
      onClearError();
    }
  };

  const clearNicknameLevelError = () => {
    if (isNicknameError(localError)) {
      setLocalError(null);
    }
    if (isNicknameError(serverError?.code)) {
      onClearError();
    }
  };

  const handleRoomCodeChange = (nextRaw: string) => {
    setRoomCode(normalizeRoomCode(nextRaw));
    clearCodeLevelError();
  };

  const handleNicknameChange = (nextValue: string) => {
    setNickname(nextValue);
    clearNicknameLevelError();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const normalizedCode = normalizeRoomCode(roomCode);
    const trimmedNickname = nickname.trim();

    if (normalizedCode.length < 4) {
      setLocalError('wrong_code');
      return;
    }

    if (!trimmedNickname) {
      setLocalError('empty_nickname');
      return;
    }

    setLocalError(null);
    onClearError();
    setSubmitting(true);
    try {
      const res = await onJoinRoom(normalizedCode, trimmedNickname, avatar);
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
        title={t('join.title')}
        subtitle={t('join.subtitle')}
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
              label={t('join.codeLabel')}
              placeholder={t('join.codePlaceholder')}
              hintText={t('join.codeHint')}
              errorText={codeError}
              value={roomCode}
              onChange={(event) => handleRoomCodeChange(event.target.value)}
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="next"
              className="uppercase tracking-[0.04em]"
            />

            <Input
              label={t('join.nicknameLabel')}
              placeholder={t('join.nicknamePlaceholder')}
              errorText={nicknameError}
              value={nickname}
              onChange={(event) => handleNicknameChange(event.target.value)}
              maxLength={24}
              autoComplete="nickname"
              enterKeyHint="done"
            />

            <AvatarPicker value={avatar} onChange={setAvatar} />
          </div>

          <Button
            type="submit"
            variant={isActionDisabled ? 'disabled' : 'primary'}
            disabled={isActionDisabled}
            className="mt-auto"
          >
            {t('home.joinRoom')}
          </Button>
        </form>
      </main>
    </div>
  );
}
