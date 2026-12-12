import { NavBar } from '@/components/NavBar';
import { useGameSocket } from '@/hooks/useGameSocket';
import { LanguageProvider, useLanguage } from '@/hooks/useLanguage';

function AppShell() {
  const { t } = useLanguage();
  const { playerView } = useGameSocket();

  return (
    <div className="min-h-dvh bg-[var(--color-background-primary)] text-[var(--color-contents-primary)]">
      <div className="min-h-dvh w-full max-w-[430px] mx-auto flex flex-col">
        <NavBar
          variant={playerView ? 'roomCode' : 'home'}
          roomCode={playerView?.code}
        />
        <main className="flex-1 px-[25px] pb-[32px] flex flex-col justify-center gap-[12px]">
          <p className="text-[12px] leading-[18px] tracking-[0.08em] uppercase text-[var(--color-contents-accent)]">
            {t('home.eyebrow')}
          </p>
          <h1 className="font-serif-display text-[34px] leading-[42.5px] font-medium text-[var(--color-contents-primary)]">
            {t('home.headline')}
          </h1>
          <p className="text-[14px] leading-[21px] text-[var(--color-contents-secondary)]">
            {t('home.subtitle')}
          </p>
        </main>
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
