import { useLanguage } from '@/hooks/useLanguage';
import type { VoteMode } from '@shared/types';

export interface VoteModePickerProps {
  value: VoteMode;
  /** Omit for guests, who see the current mode but cannot change it. */
  onChange?: (mode: VoteMode) => void;
}

const VOTE_MODES: VoteMode[] = ['blind', 'open'];

/** Lobby setting for whether submitted votes stay hidden or are shown live. */
export function VoteModePicker({ value, onChange }: VoteModePickerProps) {
  const { t } = useLanguage();

  return (
    <section className="flex flex-col gap-[12px] w-full">
      <div className="flex flex-col gap-[4px] w-full">
        <h2 className="text-[16px] leading-[24px] font-semibold text-[var(--color-contents-primary)]">
          {t('lobby.voteMode.header')}
        </h2>
        <p className="text-[12px] leading-[18px] font-normal text-[var(--color-contents-secondary)]">
          {t(`lobby.voteMode.${value}Hint`)}
        </p>
      </div>

      {onChange ? (
        <div role="group" aria-label={t('lobby.voteMode.header')} className="grid grid-cols-2 gap-[10px]">
          {VOTE_MODES.map((mode) => (
            <button
              key={mode}
              type="button"
              aria-pressed={mode === value}
              onClick={() => onChange(mode)}
              className={`min-h-[44px] px-[12px] rounded-[var(--radius-12)] border bg-[var(--color-input-bg)] text-[14px] leading-[21px] font-semibold cursor-pointer transition-colors ${
                mode === value
                  ? 'border-[var(--color-input-border-select)] text-[var(--color-contents-select)]'
                  : 'border-[var(--color-input-border-default)] text-[var(--color-input-text-secondary)]'
              }`}
            >
              {t(`lobby.voteMode.${mode}`)}
            </button>
          ))}
        </div>
      ) : (
        <p className="text-[14px] leading-[21px] font-semibold text-[var(--color-contents-select)]">
          {t(`lobby.voteMode.${value}`)}
        </p>
      )}
    </section>
  );
}
