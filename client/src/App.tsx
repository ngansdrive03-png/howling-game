import { useEffect, useState } from 'react';
import { Button } from '@/components/Button';
import { NavBar } from '@/components/NavBar';
import { PhasesBar } from '@/components/PhasesBar';
import { useGameSocket } from '@/hooks/useGameSocket';
import { LanguageProvider, useLanguage } from '@/hooks/useLanguage';
import { CreateRoomScreen } from '@/screens/CreateRoomScreen';
import { HomeScreen } from '@/screens/HomeScreen';
import { JoinRoomScreen, normalizeRoomCode } from '@/screens/JoinRoomScreen';
import { LobbyScreen } from '@/screens/LobbyScreen';
import { RoleRevealScreen } from '@/screens/RoleRevealScreen';
import type { PlayerView } from '@shared/types';

type EntryRoute = 'home' | 'create' | 'join';

function readRoomCodeFromUrl(): string {
  if (typeof window === 'undefined') {
    return '';
  }
  const param = new URLSearchParams(window.location.search).get('room');
  return param ? normalizeRoomCode(param) : '';
}

function clearRoomCodeFromUrl(): void {
  if (typeof window === 'undefined') {
    return;
  }
  const url = new URL(window.location.href);
  if (url.searchParams.has('room')) {
    url.searchParams.delete('room');
    const nextSearch = url.searchParams.toString();
    const nextUrl = `${url.pathname}${nextSearch ? `?${nextSearch}` : ''}${url.hash}`;
    window.history.replaceState(null, '', nextUrl);
  }
}

interface PhasePlaceholderProps {
  playerView: PlayerView;
  onLeaveRoom: () => void;
  onPlayAgain: () => void;
}

function PhasePlaceholder({ playerView, onLeaveRoom, onPlayAgain }: PhasePlaceholderProps) {
  const { t } = useLanguage();
  const isResults = playerView.phase === 'RESULTS';
  const activeStep =
    playerView.phase === 'NIGHT' || playerView.phase === 'DISCUSS' || playerView.phase === 'VOTE'
      ? playerView.phase
      : 'VOTE';

  return (
    <div className="flex-1 flex flex-col w-full bg-[var(--color-background-primary)]">
      {isResults ? (
        <NavBar variant="leave" onLeave={onLeaveRoom} />
      ) : (
        <NavBar variant="roomCode" roomCode={playerView.code} />
      )}
      {!isResults && <PhasesBar activePhase={activeStep} className="px-[25px]" />}
      <main className="flex-1 px-[25px] py-[32px] flex flex-col items-center justify-center text-center gap-[16px]">
        <h1 className="font-serif-display text-[34px] leading-[42.5px] font-medium text-[var(--color-contents-primary)]">
          {playerView.phase}
        </h1>
        <p className="text-[14px] leading-[21px] text-[var(--color-contents-secondary)]">
          {playerView.code}
        </p>
        {isResults && playerView.isHost && (
          <Button variant="primary" onClick={onPlayAgain}>
            {t('results.ctaHost')}
          </Button>
        )}
      </main>
    </div>
  );
}

function AppShell() {
  const { locale, t } = useLanguage();
  const {
    playerView,
    reconnecting,
    error,
    clearError,
    createRoom,
    joinRoom,
    leaveRoom,
    toggleReady,
    updateRoles,
    startGame,
    markRevealReady,
    playAgain,
  } = useGameSocket();

  const [initialInviteCode, setInitialInviteCode] = useState<string>(() => readRoomCodeFromUrl());
  const [entryRoute, setEntryRoute] = useState<EntryRoute>(() =>
    readRoomCodeFromUrl() ? 'join' : 'home',
  );

  useEffect(() => {
    if (playerView) {
      clearRoomCodeFromUrl();
    }
  }, [playerView]);

  const handleOpenCreate = () => {
    clearError();
    clearRoomCodeFromUrl();
    setInitialInviteCode('');
    setEntryRoute('create');
  };

  const handleOpenJoin = () => {
    clearError();
    setEntryRoute('join');
  };

  const handleBackHome = () => {
    clearError();
    clearRoomCodeFromUrl();
    setInitialInviteCode('');
    setEntryRoute('home');
  };

  const handleLeaveRoom = () => {
    clearRoomCodeFromUrl();
    setInitialInviteCode('');
    setEntryRoute('home');
    leaveRoom();
  };

  let content: React.ReactNode;

  if (!playerView) {
    if (reconnecting) {
      content = (
        <div className="flex-1 flex flex-col w-full bg-[var(--color-background-primary)]">
          <NavBar variant="home" />
          <main className="flex-1 px-[25px] flex items-center justify-center">
            <p className="text-[14px] leading-[21px] text-[var(--color-contents-secondary)]">
              {locale === 'vi' ? 'Đang kết nối lại…' : 'Reconnecting…'}
            </p>
          </main>
        </div>
      );
    } else if (entryRoute === 'create') {
      content = (
        <CreateRoomScreen
          onBack={handleBackHome}
          onCreateRoom={createRoom}
          serverError={error}
          onClearError={clearError}
        />
      );
    } else if (entryRoute === 'join') {
      content = (
        <JoinRoomScreen
          initialRoomCode={initialInviteCode}
          onBack={handleBackHome}
          onJoinRoom={joinRoom}
          serverError={error}
          onClearError={clearError}
        />
      );
    } else {
      const closedNotice =
        error?.code === 'host_left' ? t('lobby.cta.hostLeftHint') : undefined;
      content = (
        <HomeScreen
          onCreateRoom={handleOpenCreate}
          onJoinRoom={handleOpenJoin}
          notice={closedNotice}
          onDismissNotice={clearError}
        />
      );
    }
  } else if (playerView.phase === 'LOBBY' || playerView.phase === 'CLOSED') {
    content = (
      <LobbyScreen
        playerView={playerView}
        onLeaveRoom={handleLeaveRoom}
        onToggleReady={toggleReady}
        onUpdateRoles={updateRoles}
        onStartGame={startGame}
        serverError={error}
        onClearError={clearError}
      />
    );
  } else if (playerView.phase === 'REVEAL') {
    content = (
      <RoleRevealScreen playerView={playerView} onMarkRevealReady={markRevealReady} />
    );
  } else {
    content = (
      <PhasePlaceholder
        playerView={playerView}
        onLeaveRoom={handleLeaveRoom}
        onPlayAgain={() => {
          void playAgain();
        }}
      />
    );
  }

  return (
    <div className="min-h-dvh bg-[var(--color-background-primary)] text-[var(--color-contents-primary)]">
      <div className="min-h-dvh w-full max-w-[430px] mx-auto flex flex-col">
        {content}
      </div>
    </div>
  );
}

/** Root application component wrapping global i18n and mobile-first viewport shell. */
export default function App() {
  return (
    <LanguageProvider>
      <AppShell />
    </LanguageProvider>
  );
}
