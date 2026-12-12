import { useLanguage } from '@/hooks/useLanguage';

export interface VotingProgressProps {
  submitted: number;
  total: number;
  className?: string;
}

/**
 * Voting progress card (`Voting Progress`) displaying `{submitted} of {total} votes submitted`
 * and an N-segment progress track scaling cleanly from 3 up to 15 players.
 */
export function VotingProgress({ submitted, total, className = '' }: VotingProgressProps) {
  const { t } = useLanguage();
  const safeTotal = Math.max(0, total);
  const safeSubmitted = Math.min(safeTotal, Math.max(0, submitted));

  return (
    <div
      className={`w-full bg-[var(--color-input-bg)] border border-[var(--color-border-primary)] rounded-[var(--radius-12)] pt-[20px] pb-[25px] px-[15px] flex flex-col gap-[8px] ${className}`}
    >
      <p className="text-[14px] leading-[21px] font-medium tabular-nums text-[var(--color-contents-primary)]">
        {t('vote.progress', { submitted: safeSubmitted, total: safeTotal })}
      </p>

      <div
        role="progressbar"
        aria-valuenow={safeSubmitted}
        aria-valuemin={0}
        aria-valuemax={safeTotal}
        aria-label={t('vote.progress', { submitted: safeSubmitted, total: safeTotal })}
        className="flex items-center gap-[4px] w-full"
      >
        {Array.from({ length: safeTotal }).map((_, index) => {
          const isVoted = index < safeSubmitted;
          return (
            <span
              key={index}
              aria-hidden="true"
              className={`flex-1 min-w-0 h-[5px] rounded-[var(--radius-24)] transition-colors ${
                isVoted ? 'bg-[var(--primitive-purple)]' : 'bg-[var(--primitive-border)]'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
}
