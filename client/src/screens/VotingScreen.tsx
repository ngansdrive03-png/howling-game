import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/Button';
import { NavBar } from '@/components/NavBar';
import { PhasesBar } from '@/components/PhasesBar';
import { PlayerSelectGrid } from '@/components/PlayerSelectGrid';
import { VotingProgress } from '@/components/VotingProgress';
import { useLanguage } from '@/hooks/useLanguage';
import { formatPlayerWord } from '@shared/i18n/index';
import type { ActionAck, PlayerView } from '@shared/types';

export interface VotingScreenProps {
  playerView: PlayerView;
  onSubmitVote: (targetPlayerId: string) => Promise<ActionAck>;
}

/**
 * Voting phase screen (`Figma Section 04 · Voting — Choosing / Selected / Submitted`).
 * Displays live segmented voting progress, 2-column selectable player grid with self disabled,
 * and final vote confirmation locking the player's choice until all votes arrive.
 */
export function VotingScreen({ playerView, onSubmitVote }: VotingScreenProps) {
  const { locale, t } = useLanguage();
  const vote = playerView.vote;

  const [draftTargetId, setDraftTargetId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setDraftTargetId(null);
    setSubmitting(false);
  }, [playerView.roundNumber]);

  const sortedPlayers = useMemo(
    () => [...playerView.players].sort((a, b) => a.seatIndex - b.seatIndex),
    [playerView.players],
  );

  if (!vote) {
    return null;
  }

  const hasVoted = Boolean(vote.myTargetId);
  const activeTargetId = hasVoted ? vote.myTargetId : draftTargetId;
  const selectedPlayer = activeTargetId
    ? sortedPlayers.find((p) => p.id === activeTargetId)
    : undefined;
  const remainingVotes = Math.max(0, vote.totalPlayers - vote.submittedCount);

  const handleTogglePlayer = (playerId: string) => {
    if (hasVoted || submitting) return;
    setDraftTargetId((prev) => (prev === playerId ? null : playerId));
  };

  const handleSubmit = async () => {
    if (hasVoted || submitting || !draftTargetId) return;
    setSubmitting(true);
    try {
      await onSubmitVote(draftTargetId);
    } finally {
      setSubmitting(false);
    }
  };

  let buttonVariant: 'primary' | 'disabled' = 'disabled';
  let buttonLabel = t('vote.ctaChoose');
  let hintText = t('vote.hintChoose');

  if (hasVoted && selectedPlayer) {
    buttonVariant = 'disabled';
    buttonLabel = t('vote.ctaVoted', { name: selectedPlayer.nickname });
    hintText = t('vote.hintSelected');
  } else if (selectedPlayer) {
    buttonVariant = submitting ? 'disabled' : 'primary';
    buttonLabel = t('vote.ctaSubmit', { name: selectedPlayer.nickname });
    hintText = t('vote.hintSelected');
  }

  return (
    <div className="flex-1 flex flex-col w-full bg-[var(--color-background-primary)]">
      <NavBar variant="roomCode" roomCode={playerView.code} />
      <PhasesBar activePhase="VOTE" className="px-[25px]" />

      <main className="flex-1 px-[25px] pt-[34px] pb-[32px] flex flex-col gap-[30px]">
        <div className="w-full flex flex-col gap-[4px]">
          <h1 className="w-full font-serif-display text-[34px] leading-[42.5px] font-medium text-[var(--color-contents-primary)]">
            {hasVoted ? t('vote.ctaWait') : t('vote.title')}
          </h1>
          <p className="w-full text-[16px] leading-[24px] font-normal text-[var(--color-contents-secondary)]">
            {hasVoted
              ? t('vote.hintWait', {
                  remaining: remainingVotes,
                  playerWord: formatPlayerWord(locale, remainingVotes),
                })
              : t('vote.subtitle')}
          </p>
        </div>

        <VotingProgress submitted={vote.submittedCount} total={vote.totalPlayers} />

        <PlayerSelectGrid
          players={sortedPlayers}
          myPlayerId={playerView.myPlayerId}
          selectedIds={activeTargetId ? [activeTargetId] : []}
          onTogglePlayer={handleTogglePlayer}
          maxSelect={1}
          disabled={hasVoted || submitting}
          headerLabel={t('vote.section')}
          statusText={
            hasVoted
              ? ''
              : selectedPlayer
                ? t('night.cards.selected1')
                : t('night.robber.ctaChoose')
          }
          selectedTag={t('vote.tag')}
        />

        <Button
          variant={buttonVariant}
          disabled={buttonVariant === 'disabled'}
          onClick={handleSubmit}
          hintText={hintText}
        >
          {buttonLabel}
        </Button>
      </main>
    </div>
  );
}
