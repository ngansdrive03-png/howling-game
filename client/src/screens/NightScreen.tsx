import { useEffect, useState } from 'react';
import { NavBar } from '@/components/NavBar';
import { NightHeaderCard } from '@/components/NightHeaderCard';
import { WolfRunner } from '@/components/WolfRunner';
import { PhasesBar } from '@/components/PhasesBar';
import { useLanguage } from '@/hooks/useLanguage';
import { NightActionPanel } from '@/screens/NightActionPanel';
import type { ActionAck, NightActionInput, PlayerView } from '@shared/types';

/** Someone mid-game when their turn starts must not hit a real card or button by accident. */
const TURN_TAP_GUARD_MS = 700;

export interface NightScreenProps {
  playerView: PlayerView;
  onSubmitNightAction: (action: NightActionInput) => Promise<ActionAck>;
  onHideNightScreen: () => void;
}

/**
 * Night phase screen (`Figma Section 03 · Night Actions`).
 * Renders zero-leak Wait card, Hidden card, or the active role's private action UI
 * synchronized to the server's `stepEndsAt` countdown.
 */
export function NightScreen({
  playerView,
  onSubmitNightAction,
  onHideNightScreen,
}: NightScreenProps) {
  const { t } = useLanguage();
  const night = playerView.night;

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setNowMs(Date.now());
    if (!night?.stepEndsAt) {
      return;
    }

    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 250);

    return () => {
      window.clearInterval(timer);
    };
  }, [night?.stepEndsAt, night?.stepIndex, playerView.roundNumber]);

  useEffect(() => {
    setSubmitting(false);
  }, [night?.stepIndex, playerView.roundNumber]);

  const turnKey =
    night?.isMyTurn && !night.screenHidden ? `${playerView.roundNumber}-${night.stepIndex}` : null;
  const [tappableTurn, setTappableTurn] = useState<string | null>(null);
  useEffect(() => {
    if (turnKey === null) return;
    const timer = window.setTimeout(() => setTappableTurn(turnKey), TURN_TAP_GUARD_MS);
    return () => window.clearTimeout(timer);
  }, [turnKey]);

  if (!night) {
    return null;
  }

  const secondsRemaining =
    night.stepEndsAt !== null ? Math.max(0, Math.ceil((night.stepEndsAt - nowMs) / 1000)) : 0;
  const stepDisplay = night.stepIndex + 1;
  const totalDisplay = Math.max(1, night.totalSteps);
  const stepLabel = t('night.shared.step', { step: stepDisplay, total: totalDisplay });

  const handleSubmitAction = async (action: NightActionInput) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await onSubmitNightAction(action);
      if (res.ok && action.type === 'skip') {
        onHideNightScreen();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const isWaiting = !night.isMyTurn;
  const isHidden = night.isMyTurn && night.screenHidden;
  const isActive = night.isMyTurn && !night.screenHidden && night.activeRole !== null;

  return (
    <div className="flex-1 flex flex-col w-full bg-[var(--color-background-primary)]">
      <NavBar variant="roomCode" roomCode={playerView.code} />
      <PhasesBar activePhase="NIGHT" className="px-[20px]" />

      <main className="flex-1 px-[20px] pt-[12px] pb-[20px] flex flex-col items-center gap-[18px]">
        {(isWaiting || isHidden || !isActive) && (
          <div className="flex-1 w-full flex flex-col items-center pt-[6px]">
            <div className="w-full flex flex-col items-center gap-[18px]">
              <NightHeaderCard
                variant={isHidden ? 'hidden' : 'wait'}
                secondsRemaining={secondsRemaining}
              />

              <div className="w-full flex flex-col items-center text-center gap-[4px]">
                <p className="w-full font-serif-display text-[28px] leading-[35px] font-medium uppercase text-[var(--color-contents-accent)]">
                  {stepLabel}
                </p>
                <p className="w-full text-[14px] leading-[21px] font-normal text-[var(--color-contents-primary)]">
                  {isHidden ? t('night.shared.hidden') : t('night.shared.wait')}
                </p>
              </div>
            </div>

            {/* Takes all the space between the wait text and the hint, with the game centred in it */}
            <div className="flex-1 w-full flex flex-col items-center justify-center py-[8px]">
              <WolfRunner />
            </div>

            <p className="w-full text-center text-[12px] leading-[18px] font-normal text-[var(--color-contents-secondary)]">
              {t('night.cta.timerHint')}
            </p>
          </div>
        )}

        {isActive && (
          <div
            className={`flex-1 w-full flex flex-col items-center gap-[18px] ${
              tappableTurn === turnKey ? '' : 'pointer-events-none'
            }`}
          >
            <NightActionPanel
              key={`${playerView.roundNumber}-${night.stepIndex}`}
              night={night}
              players={playerView.players}
              myPlayerId={playerView.myPlayerId}
              secondsRemaining={secondsRemaining}
              submitting={submitting}
              onSubmitAction={handleSubmitAction}
              onHideScreen={onHideNightScreen}
            />
          </div>
        )}
      </main>
    </div>
  );
}
