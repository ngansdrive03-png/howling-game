import { useEffect, useLayoutEffect, useState } from 'react';
import { NavBar } from '@/components/NavBar';
import { useBackGuard, useWakeLock } from '@/hooks/useDeviceGuards';
import { useGameSocket } from '@/hooks/useGameSocket';
import { LanguageProvider, useLanguage } from '@/hooks/useLanguage';
import { CreateRoomScreen } from '@/screens/CreateRoomScreen';
import { DayDiscussionScreen } from '@/screens/DayDiscussionScreen';
import { HomeScreen } from '@/screens/HomeScreen';
import { JoinRoomScreen, normalizeRoomCode } from '@/screens/JoinRoomScreen';
import { LobbyScreen } from '@/screens/LobbyScreen';
import { NightScreen } from '@/screens/NightScreen';
import { ResultsScreen } from '@/screens/ResultsScreen';
import { RoleRevealScreen } from '@/screens/RoleRevealScreen';
import { VotingScreen } from '@/screens/VotingScreen';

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
    updateVoteMode,
    startGame,
    markRevealReady,
    submitNightAction,
    hideNightScreen,
    endDiscussionEarly,
    submitVote,
    playAgain,
  } = useGameSocket();

  const phase = playerView?.phase;
  useBackGuard(
    phase === 'REVEAL' || phase === 'NIGHT' || phase === 'DISCUSS' || phase === 'VOTE',
  );
  useWakeLock(phase === 'REVEAL' || phase === 'NIGHT');

  const [initialInviteCode, setInitialInviteCode] = useState<string>(() => readRoomCodeFromUrl());
  const [entryRoute, setEntryRoute] = useState<EntryRoute>(() =>
    readRoomCodeFromUrl() ? 'join' : 'home',
  );

  useEffect(() => {
    if (playerView) {
      clearRoomCodeFromUrl();
    }
  }, [playerView]);

  // Every new screen starts at the top. In Night, your own turn starting or ending counts as one.
  const screenKey = playerView
    ? `${playerView.roundNumber}-${playerView.phase}-${Boolean(playerView.night?.isMyTurn)}`
    : entryRoute;
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [screenKey]);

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
        onUpdateVoteMode={updateVoteMode}
        onStartGame={startGame}
        serverError={error}
        onClearError={clearError}
      />
    );
  } else if (playerView.phase === 'REVEAL') {
    content = (
      <RoleRevealScreen playerView={playerView} onMarkRevealReady={markRevealReady} />
    );
  } else if (playerView.phase === 'NIGHT') {
    content = (
      <NightScreen
        playerView={playerView}
        onSubmitNightAction={submitNightAction}
        onHideNightScreen={hideNightScreen}
      />
    );
  } else if (playerView.phase === 'DISCUSS') {
    content = (
      <DayDiscussionScreen
        playerView={playerView}
        onEndDiscussionEarly={endDiscussionEarly}
      />
    );
  } else if (playerView.phase === 'VOTE') {
    content = <VotingScreen playerView={playerView} onSubmitVote={submitVote} />;
  } else {
    content = (
      <ResultsScreen
        playerView={playerView}
        onLeaveRoom={handleLeaveRoom}
        onPlayAgain={playAgain}
      />
    );
  }

  return (
    <div className="safe-area min-h-dvh flex flex-col bg-[var(--color-background-primary)] text-[var(--color-contents-primary)]">
      <div className="flex-1 w-full max-w-[430px] mx-auto flex flex-col">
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
