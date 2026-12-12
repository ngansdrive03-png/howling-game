import { useLanguage } from '@/hooks/useLanguage';
import type { TranslationKey } from '@shared/i18n/index';

export type PhaseBarStep = 'REVEAL' | 'NIGHT' | 'DISCUSS' | 'VOTE';

const PHASE_STEPS: ReadonlyArray<{ id: PhaseBarStep; labelKey: TranslationKey }> = [
  { id: 'REVEAL', labelKey: 'phase.reveal' },
  { id: 'NIGHT', labelKey: 'phase.night' },
  { id: 'DISCUSS', labelKey: 'phase.discuss' },
  { id: 'VOTE', labelKey: 'phase.vote' },
];

export interface PhasesBarProps {
  activePhase: PhaseBarStep;
  className?: string;
}

/**
 * 4-step game phase progress bar: Reveal -> Night -> Discuss -> Vote.
 * Highlights completed & active segments in Howling lavender and bolds only the active label.
 */
export function PhasesBar({ activePhase, className = '' }: PhasesBarProps) {
  const { t } = useLanguage();
  const activeIndex = PHASE_STEPS.findIndex((step) => step.id === activePhase);

  return (
    <nav aria-label="Game phases" className={`w-full ${className}`}>
      <ol className="grid grid-cols-4 gap-[10px] w-full list-none m-0 p-0">
        {PHASE_STEPS.map((step, index) => {
          const isFilled = index <= activeIndex;
          const isCurrent = index === activeIndex;

          return (
            <li
              key={step.id}
              aria-current={isCurrent ? 'step' : undefined}
              className="flex flex-col items-center gap-[8px] min-w-0"
            >
              <span
                aria-hidden="true"
                className={`h-[3px] w-full rounded-[1px] transition-colors ${
                  isFilled ? 'bg-[var(--primitive-purple)]' : 'bg-[var(--primitive-border)]'
                }`}
              />
              <span
                className={`w-full text-center text-[11px] leading-[16.5px] truncate transition-colors ${
                  isCurrent
                    ? 'font-semibold text-[var(--primitive-purple)]'
                    : 'font-normal text-[var(--primitive-muted)]'
                }`}
              >
                {t(step.labelKey)}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
