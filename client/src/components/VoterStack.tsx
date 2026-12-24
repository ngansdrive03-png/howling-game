import { useEffect, useRef, useState } from 'react';
import { AVATAR_ASSETS } from '@/assets';
import { useLanguage } from '@/hooks/useLanguage';
import { formatVotes } from '@shared/i18n/index';
import type { PublicPlayerView } from '@shared/types';

const MAX_STACKED_AVATARS = 4;

export interface VoterStackProps {
  targetName: string;
  voters: PublicPlayerView[];
}

/**
 * Open voting: overlapping voter avatars plus the vote total, at a fixed height however many
 * votes arrive. Tapping opens the full name list, since avatars repeat across players.
 */
export function VoterStack({ targetName, voters }: VoterStackProps) {
  const { locale, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const total = formatVotes(locale, voters.length);

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={t('vote.showVoters', { name: targetName, votes: total })}
        onClick={() => setOpen(true)}
        className="w-full min-h-[44px] px-[12px] flex items-center justify-between gap-[8px] border-t border-[var(--color-border-primary)] cursor-pointer"
      >
        <span aria-hidden="true" className="flex items-center">
          {voters.slice(0, MAX_STACKED_AVATARS).map((voter, index) => (
            <img
              key={voter.id}
              src={AVATAR_ASSETS[voter.avatar]}
              alt=""
              width={24}
              height={24}
              className={`w-[24px] h-[24px] rounded-full shrink-0 bg-[var(--color-input-bg)] ring-2 ring-[var(--color-input-bg)] ${
                index > 0 ? 'ml-[-8px]' : ''
              }`}
            />
          ))}
        </span>
        <span className="text-[14px] leading-[21px] font-semibold tabular-nums whitespace-nowrap text-[var(--color-contents-select)]">
          {total}
        </span>
      </button>
      {open && (
        <VoterDialog
          title={t('vote.votersTitle', { name: targetName })}
          total={total}
          voters={voters}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

interface VoterDialogProps {
  title: string;
  total: string;
  voters: PublicPlayerView[];
  onClose: () => void;
}

/** Native modal dialog, so Escape, focus trapping and focus restoration come from the browser. */
function VoterDialog({ title, total, voters, onClose }: VoterDialogProps) {
  const { t } = useLanguage();
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="m-auto w-[calc(100%-48px)] max-w-[340px] max-h-[80dvh] rounded-[var(--radius-16)] border border-[var(--color-border-primary)] bg-[var(--color-surface-primary)] text-[var(--color-contents-primary)] backdrop:bg-black/75"
    >
      <div className="max-h-[80dvh] p-[24px] flex flex-col gap-[16px]">
        <div className="flex flex-col gap-[4px]">
          <h2 className="font-serif-display text-[28px] leading-[34px] font-medium break-words">
            {title}
          </h2>
          <p className="text-[14px] leading-[21px] text-[var(--color-contents-secondary)]">{total}</p>
        </div>
        <ul className="flex flex-col gap-[10px] min-h-0 overflow-y-auto">
          {voters.map((voter) => (
            <li key={voter.id} className="flex items-center gap-[10px] min-w-0">
              <img
                src={AVATAR_ASSETS[voter.avatar]}
                alt=""
                aria-hidden="true"
                width={32}
                height={32}
                className="w-[32px] h-[32px] rounded-full shrink-0"
              />
              <span className="min-w-0 break-words text-[14px] leading-[21px] font-semibold">
                {voter.nickname}
              </span>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[46px] shrink-0 rounded-[var(--radius-12)] bg-[var(--color-button-accent-bg)] text-[var(--color-button-accent-label)] font-semibold text-[16px] leading-[24px] cursor-pointer"
        >
          {t('vote.closeVoters')}
        </button>
      </div>
    </dialog>
  );
}
