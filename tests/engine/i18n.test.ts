import { describe, expect, it } from 'vitest';
import { CENTRE_CARD_COUNT, MAX_PLAYERS, MIN_PLAYERS, ROLE_IDS, ROLE_META } from '../../shared/roles';
import { en } from '../../shared/i18n/en';
import { vi } from '../../shared/i18n/vi';
import {
  formatPlayerWord,
  formatVotes,
  getAvatarName,
  getRoleBody,
  getRoleName,
  getRoleTagline,
  getTeamBadgeLabel,
  getTeamName,
  t,
} from '../../shared/i18n';

describe('ROLE_META and game bounds', () => {
  it('defines player bounds and centre card count', () => {
    expect(MIN_PLAYERS).toBe(3);
    expect(MAX_PLAYERS).toBe(15);
    expect(CENTRE_CARD_COUNT).toBe(3);
  });

  it('defines all 12 ONUW roles with canonical wake order and caps', () => {
    expect(Object.keys(ROLE_META)).toHaveLength(12);
    expect(ROLE_IDS).toHaveLength(12);

    expect(ROLE_META.doppelganger.nightOrder).toBe(1);
    expect(ROLE_META.werewolf.nightOrder).toBe(2);
    expect(ROLE_META.minion.nightOrder).toBe(3);
    expect(ROLE_META.mason.nightOrder).toBe(4);
    expect(ROLE_META.seer.nightOrder).toBe(5);
    expect(ROLE_META.robber.nightOrder).toBe(6);
    expect(ROLE_META.troublemaker.nightOrder).toBe(7);
    expect(ROLE_META.drunk.nightOrder).toBe(8);
    expect(ROLE_META.insomniac.nightOrder).toBe(9);

    expect(ROLE_META.villager.nightOrder).toBeNull();
    expect(ROLE_META.hunter.nightOrder).toBeNull();
    expect(ROLE_META.tanner.nightOrder).toBeNull();

    expect(ROLE_META.werewolf.maxCount).toBe(3);
    expect(ROLE_META.mason.maxCount).toBe(2);
    expect(ROLE_META.villager.maxCount).toBe(6);

    const singleCapRoles = [
      'doppelganger',
      'minion',
      'seer',
      'robber',
      'troublemaker',
      'drunk',
      'insomniac',
      'hunter',
      'tanner',
    ] as const;
    for (const role of singleCapRoles) {
      expect(ROLE_META[role].maxCount).toBe(1);
    }

    expect(ROLE_META.werewolf.team).toBe('werewolf');
    expect(ROLE_META.minion.team).toBe('werewolf');
    expect(ROLE_META.tanner.team).toBe('tanner');
    expect(ROLE_META.doppelganger.team).toBe('copy');
    expect(ROLE_META.villager.team).toBe('village');
    expect(ROLE_META.hunter.team).toBe('village');
  });
});

describe('formatVotes', () => {
  it('pluralises Australian English votes and formats Vietnamese votes', () => {
    expect(formatVotes('en', 0)).toBe('0 votes');
    expect(formatVotes('en', 1)).toBe('1 vote');
    expect(formatVotes('en', 3)).toBe('3 votes');
    expect(formatVotes('vi', 0)).toBe('0 vote');
    expect(formatVotes('vi', 1)).toBe('1 vote');
    expect(formatVotes('vi', 3)).toBe('3 vote');
  });
});

describe('i18n dictionary and t()', () => {
  it('has complete key parity and non-empty values in EN and VI', () => {
    const enKeys = Object.keys(en).sort();
    const viKeys = Object.keys(vi).sort();
    expect(enKeys).toEqual(viKeys);
    for (const key of enKeys) {
      expect(en[key as keyof typeof en].length).toBeGreaterThan(0);
      expect(vi[key as keyof typeof vi].length).toBeGreaterThan(0);
    }
  });

  it('returns exact Figma EN and VI translations', () => {
    expect(t('en', 'results.villageWins')).toBe('Village team wins');
    expect(t('vi', 'results.villageWins')).toBe('Dân Làng thắng');
    expect(t('en', 'home.headline')).toBe('Trust no one. Play with everyone.');
    expect(t('vi', 'home.headline')).toBe('Đừng tin đứa nào hết.');
    expect(t('vi', 'results.ctaHint')).toBe('Còn thở còn gở.');
    expect(t('vi', 'roles.werewolf.tagline')).toBe('À HÚUUU');
    expect(getRoleName('en', 'seer')).toBe('Seer');
    expect(getRoleName('vi', 'seer')).toBe('Tiên Tri');
    expect(getRoleName('vi', 'mason')).toBe('Mason');
  });

  it('uses Australian English spelling and 15-player cap', () => {
    expect(t('en', 'night.cards.section')).toBe('Centre cards');
    expect(t('en', 'home.metaLine')).toContain('3–15 players');
    expect(t('vi', 'home.metaLine')).toContain('3–15 người');
    expect(t('en', 'error.roomFull', { max: 15 })).toContain('15/15 players');
    expect(t('vi', 'error.roomFull', { max: 15 })).toContain('15/15 người');
  });

  it('interpolates runtime parameters cleanly', () => {
    expect(t('en', 'night.shared.eyebrow', { step: 2, total: 6 })).toBe('YOUR TURN · STEP 2 OF 6');
    expect(t('vi', 'night.shared.eyebrow', { step: 2, total: 6 })).toBe('LƯỢT CỦA BẠN · VAI TRÒ 2/6');
    expect(
      t('en', 'results.summary.village', {
        name: 'Morgan',
        votes: formatVotes('en', 3),
      }),
    ).toBe('Morgan was eliminated with 3 votes. A Werewolf fell. The village is safe.');
    expect(t('en', 'night.shared.step', { step: 1 })).toBe('STEP 1 OF {total}');
  });

  it('resolves role metadata helpers, team badges, avatars, and player nouns', () => {
    for (const role of ROLE_IDS) {
      expect(getRoleName('en', role).length).toBeGreaterThan(0);
      expect(getRoleName('vi', role).length).toBeGreaterThan(0);
      expect(getRoleTagline('en', role).length).toBeGreaterThan(0);
      expect(getRoleTagline('vi', role).length).toBeGreaterThan(0);
      expect(getRoleBody('en', role).length).toBeGreaterThan(0);
      expect(getRoleBody('vi', role).length).toBeGreaterThan(0);
    }

    expect(getTeamBadgeLabel('en', 'solo')).toBe('YOU ARE ON YOUR OWN');
    expect(getTeamBadgeLabel('vi', 'solo')).toBe('SOLO 1v10');
    expect(getTeamBadgeLabel('en', 'copy')).toBe('COPIES ANOTHER ROLE');
    expect(getTeamBadgeLabel('vi', 'copy')).toBe('CÓP-PY-PA-TE');
    expect(getTeamName('en', 'village')).toBe('Village team');
    expect(getTeamName('vi', 'werewolf')).toBe('Phe Ma Sói');

    expect(getAvatarName('en', 'wolf')).toBe('Wolf');
    expect(getAvatarName('vi', 'wolf')).toBe('Wolf');
    expect(formatPlayerWord('en', 1)).toBe('player');
    expect(formatPlayerWord('en', 2)).toBe('players');
    expect(formatPlayerWord('vi', 2)).toBe('người');
  });
});
