import { useEffect, useState } from 'react';
import { Button } from '@/components/Button';
import { GameCard } from '@/components/GameCard';
import { NavBar } from '@/components/NavBar';
import { PhasesBar } from '@/components/PhasesBar';
import { useLanguage } from '@/hooks/useLanguage';
import { formatPlayerWord, getRoleBody, getRoleTagline } from '@shared/i18n/index';
import type { PlayerView } from '@shared/types';

export interface RoleRevealScreenProps {
  playerView: PlayerView;
  onMarkRevealReady: () => void;
}

/**
 * Private Role Reveal screen (`Figma Section 02 · Role Reveal (12 Roles + Hidden)`).
 * Displays the player's dealt role card with team badge, tagline, and night-action summary,
 * then flips face-down (`Role hidden`) while counting remaining players.
 */
export function RoleRevealScreen({ playerView, onMarkRevealReady }: RoleRevealScreenProps) {
  const { locale, t } = useLanguage();
  const reveal = playerView.reveal;

  const [isHidden, setIsHidden] = useState<boolean>(() => Boolean(reveal?.isReady));

  useEffect(() => {
    setIsHidden(Boolean(reveal?.isReady));
  }, [playerView.roundNumber]);

  if (!reveal) {
    return null;
  }

  const remainingPlayers = Math.max(0, reveal.totalPlayers - reveal.readyCount);

  const handleHideRole = () => {
    setIsHidden(true);
    if (!reveal.isReady) {
      onMarkRevealReady();
    }
  };

  const handlePeekRole = () => {
    setIsHidden(false);
  };

  const hiddenHintText =
    remainingPlayers > 0
      ? t('reveal.hidden.hint', {
          count: remainingPlayers,
          playerWord: formatPlayerWord(locale, remainingPlayers),
        })
      : t('reveal.hint', {
          ready: reveal.readyCount,
          total: reveal.totalPlayers,
        });

  return (
    <div className="flex-1 flex flex-col w-full bg-[var(--color-background-primary)]">
      <NavBar variant="roomCode" roomCode={playerView.code} />
      <PhasesBar activePhase="REVEAL" className="px-[20px]" />

      <main className="flex-1 px-[20px] pt-[12px] pb-[20px] flex flex-col items-center gap-[20px]">
        <div className="w-full flex flex-col items-center text-center">
          <h1 className="w-full font-serif-display text-[28px] leading-[34px] font-medium text-[var(--color-contents-primary)]">
            {isHidden ? t('reveal.hidden.title') : t('reveal.title')}
          </h1>
          <p className="w-full text-[12px] leading-[18px] font-normal text-[var(--color-contents-secondary)]">
            {isHidden ? t('reveal.hidden.subtitle') : t('reveal.subtitle')}
          </p>
        </div>

        <div className="flex-1 w-full flex flex-col items-center justify-center gap-[20px]">
          {isHidden ? (
            <GameCard variant="faceDown" size="hero" />
          ) : (
            <GameCard variant="revealed" size="hero" role={reveal.myRole} />
          )}

          {!isHidden && (
            <div className="w-full flex flex-col items-center text-center gap-[5px]">
              <h2 className="w-full font-serif-display text-[24px] leading-[30px] font-medium text-[var(--color-contents-primary)]">
                {getRoleTagline(locale, reveal.myRole)}
              </h2>
              <p className="w-full text-[12px] leading-[18px] font-normal text-[var(--color-contents-secondary)]">
                {getRoleBody(locale, reveal.myRole)}
              </p>
            </div>
          )}
        </div>

        <div className="w-full">
          {isHidden ? (
            <Button variant="accent" onClick={handlePeekRole} hintText={hiddenHintText}>
              {t('reveal.hidden.cta')}
            </Button>
          ) : (
            <Button
              variant="primary"
              onClick={handleHideRole}
              hintText={t('reveal.hint', {
                ready: reveal.readyCount,
                total: reveal.totalPlayers,
              })}
            >
              {t('reveal.cta')}
            </Button>
          )}
        </div>
      </main>
    </div>
  );
}
