import { useEffect, useRef, useState } from 'react';
import { AVATAR_ASSETS } from '@/assets';
import { useLanguage } from '@/hooks/useLanguage';
import { formatVotes } from '@shared/i18n/index';
import type { PublicPlayerView } from '@shared/types';

const MAX_STACKED_AVATARS = 3;

export interface VoterStackProps {
  targetName: string;
  voters: PublicPlayerView[];
}

/**
 * Open voting: overlapping voter avatars plus the vote count, laid over the empty row under the
 * player's name so cards never change size. The parent card must be `relative`. The tap area is
 * 44px tall and starts after the avatar. Tapping opens the full name list, since avatars repeat.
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
        className="absolute bottom-0 right-0 left-[72px] h-[44px] pr-[12px] flex items-center gap-[6px] cursor-pointer"
      >
        {/* Avatars that do not fit wrap out of sight, so none is ever cut in half */}
        <span
          aria-hidden="true"
          className="flex flex-wrap content-start gap-y-[4px] min-w-0 h-[22px] p-[2px] -m-[2px] overflow-hidden"
        >
          {voters.slice(0, MAX_STACKED_AVATARS).map((voter, index) => (
            <img
              key={voter.id}
              src={AVATAR_ASSETS[voter.avatar]}
              alt=""
              width={18}
              height={18}
              className={`w-[18px] h-[18px] rounded-full shrink-0 bg-[var(--color-input-bg)] ring-2 ring-[var(--color-input-bg)] ${
                index > 0 ? 'ml-[-5px]' : ''
              }`}
            />
          ))}
        </span>
        <span className="text-[12px] leading-[18px] font-semibold tabular-nums whitespace-nowrap text-[var(--color-contents-select)]">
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
