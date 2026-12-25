import { useEffect, useState } from 'react';
import { ARTWORK_ASSETS } from '@/assets';
import { Button } from '@/components/Button';
import { NavBar } from '@/components/NavBar';
import { PhasesBar } from '@/components/PhasesBar';
import { useLanguage } from '@/hooks/useLanguage';
import type { PlayerView } from '@shared/types';

export interface DayDiscussionScreenProps {
  playerView: PlayerView;
  onEndDiscussionEarly: () => void;
}

function formatMinutesSeconds(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(clamped / 60);
  const seconds = clamped % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Day Discussion phase screen (`Figma Section 04 · Day Discussion Host & Guest`).
 * Strictly memory-based (zero night-info recall or role peek controls) with a live
 * synced `MM:SS` countdown and Host-only `End discussion & vote` CTA.
 */
export function DayDiscussionScreen({
  playerView,
  onEndDiscussionEarly,
}: DayDiscussionScreenProps) {
  const { t } = useLanguage();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [endingEarly, setEndingEarly] = useState(false);

  const endsAt = playerView.discussionEndsAt;

  useEffect(() => {
    setNowMs(Date.now());
    setEndingEarly(false);
    if (!endsAt) {
      return;
    }

    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 250);

    return () => {
      window.clearInterval(timer);
    };
  }, [endsAt, playerView.roundNumber]);

  const remainingSeconds = endsAt !== null ? Math.max(0, Math.ceil((endsAt - nowMs) / 1000)) : 0;
  const formattedTime = formatMinutesSeconds(remainingSeconds);

  const handleEndEarly = () => {
    if (!playerView.isHost || endingEarly) return;
    setEndingEarly(true);
    onEndDiscussionEarly();
  };

  return (
    <div className="flex-1 flex flex-col w-full bg-[var(--color-background-primary)]">
      <NavBar variant="roomCode" roomCode={playerView.code} />
      <PhasesBar activePhase="DISCUSS" className="px-[20px]" />

      {/* Takes the height the text leaves free, up to the full picture, so the button stays on screen */}
      <div className="relative w-full overflow-hidden mt-[12px] basis-[78px] grow-[999] shrink-0 max-h-[min(59vw,254px)]">
        <img
          src={ARTWORK_ASSETS.villagePanorama}
          alt=""
          aria-hidden="true"
          width={390}
          height={230}
          className="absolute inset-0 w-full h-full object-cover object-[50%_40%] select-none"
        />
      </div>

      <main className="flex-1 px-[20px] pt-[12px] pb-[20px] flex flex-col items-center justify-between gap-[20px]">
        <div className="w-full flex flex-col items-center gap-[20px]">
          <div className="w-full flex flex-col items-center text-center gap-[4px]">
            <h1 className="w-full font-serif-display text-[34px] leading-[42.5px] font-medium text-[var(--color-contents-primary)]">
              {t('day.title')}
            </h1>
            <p className="w-full text-[16px] leading-[24px] font-normal text-[var(--color-contents-secondary)]">
              {t('day.subtitle')}
            </p>
          </div>

          <section
            aria-label={t('day.timerLabel')}
            className="w-full bg-[var(--color-input-bg)] border border-[var(--color-border-primary)] rounded-[var(--radius-16)] py-[18px] px-[16px] flex flex-col items-center justify-center gap-[12px] text-center"
          >
            <p className="w-full text-[14px] leading-[21px] font-medium uppercase text-[var(--color-contents-accent)]">
              {t('day.timerLabel')}
            </p>
            {/* Bottom padding offsets old-style digits (3, 4, 5, 7, 9), which hang below the line */}
            <p
              aria-live="off"
              className="w-full font-sc-display text-[60px] leading-[1] pb-[20px] font-normal tabular-nums text-[var(--color-contents-primary)]"
            >
              {formattedTime}
            </p>
            <p className="w-full text-[14px] leading-[21px] font-normal text-[var(--color-contents-secondary)]">
              {t('day.timerHint')}
            </p>
          </section>

          <div className="w-full flex flex-col items-center text-center gap-[4px]">
            <h2 className="w-full font-serif-display text-[28px] leading-[35px] font-medium text-[var(--color-contents-primary)]">
              {t('day.promptTitle')}
            </h2>
            <p className="w-full text-[14px] leading-[21px] font-normal text-[var(--color-contents-secondary)]">
              {t('day.promptBody')}
            </p>
          </div>
        </div>

        <div className="w-full">
          {playerView.isHost ? (
            <Button
              variant="primary"
              disabled={endingEarly}
              onClick={handleEndEarly}
              hintText={t('day.ctaHostHint')}
            >
              {t('day.ctaHost')}
            </Button>
          ) : (
            <p className="w-full text-center text-[12px] leading-[18px] font-normal text-[var(--color-contents-secondary)]">
              {t('day.ctaGuestFooter')}
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
