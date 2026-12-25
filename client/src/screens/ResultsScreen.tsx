import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ROLE_ASSETS } from '@/assets';
import { Button } from '@/components/Button';
import { ConfirmModal } from '@/components/ConfirmModal';
import { NavBar } from '@/components/NavBar';
import { ResultsRow } from '@/components/ResultsRow';
import { useLanguage } from '@/hooks/useLanguage';
import { formatVotes, getRoleName } from '@shared/i18n/index';
import type {
  ActionAck,
  Locale,
  OvernightEvent,
  PlayerView,
  PublicPlayerView,
  RoleId,
  RoundResults,
  TeamId,
} from '@shared/types';

export interface ResultsScreenProps {
  playerView: PlayerView;
  onLeaveRoom: () => void;
  onPlayAgain: () => Promise<ActionAck>;
}

function formatNameList(names: string[], locale: Locale): string {
  if (names.length === 0) return '';
  if (names.length === 1) return names[0];
  const conjunction = locale === 'vi' ? 'và' : 'and';
  if (names.length === 2) {
    return `${names[0]} ${conjunction} ${names[1]}`;
  }
  return `${names.slice(0, -1).join(', ')} ${conjunction} ${names[names.length - 1]}`;
}

function renderHighlightedNames(text: string): ReactNode {
  const parts = text.split(/(\u0001[^\u0002]+\u0002)/g);
  return parts.map((part, index) => {
    if (part.startsWith('\u0001') && part.endsWith('\u0002')) {
      return (
        <span key={index} className="text-[var(--color-contents-select)]">
          {part.slice(1, -1)}
        </span>
      );
    }
    return part;
  });
}

function getWinningTeamIconRole(team: TeamId): RoleId {
  if (team === 'werewolf') return 'werewolf';
  if (team === 'tanner') return 'tanner';
  return 'villager';
}

function resolveEffectiveDisplayRole(results: RoundResults, playerId: string): RoleId {
  const finalCard = results.finalRoles[playerId] ?? results.initialRoles[playerId];
  if (finalCard !== 'doppelganger') {
    return finalCard;
  }
  if (Object.prototype.hasOwnProperty.call(results.doppelgangerCopiedRoles, playerId)) {
    return results.doppelgangerCopiedRoles[playerId];
  }
  const copied = Object.values(results.doppelgangerCopiedRoles);
  return copied[0] ?? 'doppelganger';
}

/**
 * Results screen (`Figma Sections 04 & 06 · Results & Edge Cases`).
 * Covers all 8 ONUW outcome reasons, personal win/loss badge, full player breakdown,
 * two-tone overnight recap card, and Host `Play again` vs Guest `Waiting for host`.
 */
export function ResultsScreen({
  playerView,
  onLeaveRoom,
  onPlayAgain,
}: ResultsScreenProps) {
  const { locale, t } = useLanguage();
  const results = playerView.results;

  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [restarting, setRestarting] = useState(false);

  useEffect(() => {
    setRestarting(false);
    setShowLeaveConfirm(false);
  }, [playerView.roundNumber]);

  const sortedPlayers = useMemo(
    () => [...playerView.players].sort((a, b) => a.seatIndex - b.seatIndex),
    [playerView.players],
  );

  const playerMap = useMemo(() => {
    const map = new Map<string, PublicPlayerView>();
    for (const p of playerView.players) {
      map.set(p.id, p);
    }
    return map;
  }, [playerView.players]);

  if (!results) {
    return null;
  }

  const nameOf = (id: string): string => playerMap.get(id)?.nickname ?? id;
  const markName = (id: string): string => `\u0001${nameOf(id)}\u0002`;
  const roundLabel = String(Math.max(1, playerView.roundNumber)).padStart(2, '0');
  const myWon = Boolean(results.playerOutcomes[playerView.myPlayerId]);

  const winningTeamTitle =
    results.winningTeam === 'werewolf'
      ? t('results.werewolfWins')
      : results.winningTeam === 'tanner'
        ? t('results.tannerWins')
        : t('results.villageWins');

  const buildSummaryText = (): string => {
    switch (results.reason) {
      case 'no_elimination_werewolf_win':
        return t('results.summary.noElimWerewolf');
      case 'no_elimination_village_win':
        return t('results.summary.noElimVillage');
      case 'hunter_chain': {
        if (results.hunterKill) {
          return t('results.summary.hunter', {
            hunter: markName(results.hunterKill.hunterId),
            target: markName(results.hunterKill.targetId),
            targetRole: getRoleName(locale, results.hunterKill.targetRole),
          });
        }
        break;
      }
      case 'tanner_eliminated': {
        const tannerId =
          results.eliminatedIds.find((id) => resolveEffectiveDisplayRole(results, id) === 'tanner') ??
          results.eliminatedIds[0];
        if (tannerId) {
          return t('results.summary.tanner', {
            name: markName(tannerId),
            votes: formatVotes(locale, results.voteCounts[tannerId] ?? 0),
          });
        }
        break;
      }
      case 'tied_elimination': {
        const names = formatNameList(results.eliminatedIds.map(markName), locale);
        const firstId = results.eliminatedIds[0];
        const votes = formatVotes(locale, firstId ? results.voteCounts[firstId] ?? 0 : 0);
        return results.winningTeam === 'village'
          ? t('results.summary.tiedVillage', { names, votes })
          : t('results.summary.tiedWerewolf', { names, votes });
      }
      case 'minion_no_werewolf_win': {
        const targetId = results.eliminatedIds[0];
        return t('results.summary.minionNoWerewolf', {
          name: targetId ? markName(targetId) : '',
          votes: formatVotes(locale, targetId ? results.voteCounts[targetId] ?? 0 : 0),
        });
      }
      case 'werewolf_eliminated': {
        const targetId = results.eliminatedIds[0];
        return t('results.summary.village', {
          name: targetId ? markName(targetId) : '',
          votes: formatVotes(locale, targetId ? results.voteCounts[targetId] ?? 0 : 0),
        });
      }
      case 'villager_eliminated': {
        const targetId = results.eliminatedIds[0];
        return t('results.summary.werewolf', {
          name: targetId ? markName(targetId) : '',
          votes: formatVotes(locale, targetId ? results.voteCounts[targetId] ?? 0 : 0),
        });
      }
    }

    const fallbackId = results.eliminatedIds[0];
    return fallbackId
      ? t('results.summary.village', {
          name: markName(fallbackId),
          votes: formatVotes(locale, results.voteCounts[fallbackId] ?? 0),
        })
      : t('results.summary.noElimVillage');
  };

  const formatOvernightEvent = (event: OvernightEvent): string => {
    switch (event.kind) {
      case 'doppelganger_copy':
        return t('results.recap.doppelgangerCopy', {
          actor: markName(event.actorId),
          target: markName(event.targetId),
          role: getRoleName(locale, event.copiedRole),
        });
      case 'werewolf_peek':
        return t('results.recap.werewolfPeek', {
          actor: markName(event.actorId),
          num: event.centreIndex + 1,
          role: getRoleName(locale, event.seenRole),
        });
      case 'seer_player':
        return t('results.recap.seerPlayer', {
          actor: markName(event.actorId),
          target: markName(event.targetId),
          role: getRoleName(locale, event.seenRole),
        });
      case 'seer_centre':
        return t('results.recap.seerCentre', {
          actor: markName(event.actorId),
          num1: event.centreIndices[0] + 1,
          role1: getRoleName(locale, event.seenRoles[0]),
          num2: event.centreIndices[1] + 1,
          role2: getRoleName(locale, event.seenRoles[1]),
        });
      case 'robber_swap':
        return t('results.recap.robberSwap', {
          actor: markName(event.actorId),
          target: markName(event.targetId),
          actorFrom: getRoleName(locale, event.actorFromRole),
          actorTo: getRoleName(locale, event.actorToRole),
          targetFrom: getRoleName(locale, event.targetFromRole),
          targetTo: getRoleName(locale, event.targetToRole),
        });
      case 'troublemaker_swap':
        return t('results.recap.troublemakerSwap', {
          actor: markName(event.actorId),
          targetA: markName(event.targetAId),
          targetB: markName(event.targetBId),
          targetAFrom: getRoleName(locale, event.targetAFromRole),
          targetATo: getRoleName(locale, event.targetAToRole),
          targetBFrom: getRoleName(locale, event.targetBFromRole),
          targetBTo: getRoleName(locale, event.targetBToRole),
        });
      case 'drunk_swap':
        return t('results.recap.drunkSwap', {
          actor: markName(event.actorId),
          num: event.centreIndex + 1,
          actorFrom: getRoleName(locale, event.actorFromRole),
          actorTo: getRoleName(locale, event.actorToRole),
        });
    }
  };

  const handlePlayAgain = async () => {
    if (!playerView.isHost || restarting) return;
    setRestarting(true);
    try {
      await onPlayAgain();
    } finally {
      setRestarting(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col w-full bg-[var(--color-background-primary)]">
      <NavBar
        variant="leave"
        onLeave={() => {
          if (playerView.isHost) {
            setShowLeaveConfirm(true);
          } else {
            onLeaveRoom();
          }
        }}
      />

      <main className="flex-1 px-[20px] pt-[12px] pb-[20px] flex flex-col items-center gap-[20px]">
        <p className="w-full text-center text-[14px] leading-[21px] font-medium uppercase text-[var(--color-contents-accent)]">
          {t('results.eyebrow', { round: roundLabel })}
        </p>

        <section className="w-full flex flex-col items-center gap-[15px] text-center">
          <div className="w-[58px] h-[58px] rounded-full border border-[var(--color-icon-accent)] p-[8px] flex items-center justify-center shrink-0">
            <img
              src={ROLE_ASSETS[getWinningTeamIconRole(results.winningTeam)]}
              alt=""
              aria-hidden="true"
              width={40}
              height={40}
              className="w-[40px] h-[40px] shrink-0"
            />
          </div>

          <h1 className="w-full font-serif-display text-[38px] leading-[42px] font-medium text-[var(--color-contents-primary)]">
            {winningTeamTitle}
          </h1>

          <div className="bg-[var(--color-surface-primary)] border border-[var(--color-border-select)] rounded-[var(--radius-100)] px-[18px] py-[2px] inline-flex items-center justify-center">
            <span className="font-serif-display text-[28px] leading-[35px] font-normal text-[var(--color-contents-primary)]">
              {myWon ? t('results.badgeWin') : t('results.badgeLose')}
            </span>
          </div>

          <p className="w-full text-[16px] leading-[24px] font-normal text-[var(--color-contents-secondary)]">
            {renderHighlightedNames(buildSummaryText())}
          </p>
        </section>

        <section className="w-full flex flex-col gap-[10px]">
          <div className="w-full flex flex-col gap-[8px]">
            <h2 className="w-full font-serif-display text-[28px] leading-[35px] font-medium text-[var(--color-contents-primary)]">
              {t('results.section')}
            </h2>

            <div className="flex items-center justify-between gap-2 w-full text-[14px] leading-[21px] font-medium text-[var(--color-contents-secondary)]">
              <span>{t('results.finalRoles')}</span>
              <span className="text-right">{t('results.votes')}</span>
            </div>
          </div>

          <div className="flex flex-col gap-[10px] w-full">
            {sortedPlayers.map((player) => {
              const finalRole =
                results.finalRoles[player.id] ?? results.initialRoles[player.id] ?? 'villager';
              const targetId = results.votes[player.id];
              const votedForName = targetId ? nameOf(targetId) : undefined;
              return (
                <ResultsRow
                  key={player.id}
                  player={player}
                  isMe={player.id === playerView.myPlayerId}
                  finalRole={finalRole}
                  votesReceived={results.voteCounts[player.id] ?? 0}
                  votedForName={votedForName}
                  eliminated={results.eliminatedIds.includes(player.id)}
                />
              );
            })}
          </div>
        </section>

        <section className="w-full bg-[var(--color-surface-primary)] border border-[var(--color-border-primary)] rounded-[var(--radius-12)] px-[12px] py-[10px] flex flex-col gap-[6px] text-[14px] leading-[21px]">
          <h2 className="font-medium text-[var(--color-contents-accent)]">
            {t('results.recap.header')}
          </h2>

          {results.overnightLog.length === 0 ? (
            <p className="font-normal text-[var(--color-contents-secondary)]">
              {t('results.recap.noChanges')}
            </p>
          ) : (
            <div className="flex flex-col gap-[6px] font-normal text-[var(--color-contents-secondary)]">
              {results.overnightLog.map((event, index) => {
                const lines = formatOvernightEvent(event).split('\n');
                return (
                  <div key={`${event.kind}-${event.actorId}-${index}`} className="flex flex-col">
                    <p>{renderHighlightedNames(lines[0])}</p>
                    {lines.length > 1 && (
                      <ul className="list-disc pl-[21px] m-0">
                        {lines.slice(1).map((detail, detailIdx) => (
                          <li key={detailIdx}>{renderHighlightedNames(detail)}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <p className="font-normal text-[var(--color-contents-secondary)]">
            <span className="text-[var(--color-contents-accent)]">
              {t('results.recap.centreCardsPrefix')}
            </span>{' '}
            <span>
              {results.centreCards.map((role) => getRoleName(locale, role)).join(' · ')}
            </span>
          </p>
        </section>

        <div className="mt-auto w-full">
          {playerView.isHost ? (
            <Button
              variant={restarting ? 'disabled' : 'primary'}
              disabled={restarting}
              onClick={handlePlayAgain}
              hintText={t('results.ctaHint')}
            >
              {t('results.ctaHost')}
            </Button>
          ) : (
            <Button variant="disabled" disabled hintText={t('results.ctaHint')}>
              {t('results.ctaGuest')}
            </Button>
          )}
        </div>
      </main>

      <ConfirmModal
        open={showLeaveConfirm}
        title={t('modal.leaveHostTitle')}
        body={t('modal.leaveHostBody')}
        confirmLabel={t('modal.leaveHostConfirm')}
        cancelLabel={t('modal.leaveCancel')}
        confirmTone="danger"
        onConfirm={() => {
          setShowLeaveConfirm(false);
          onLeaveRoom();
        }}
        onCancel={() => setShowLeaveConfirm(false)}
      />
    </div>
  );
}
