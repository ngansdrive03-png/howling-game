import type { AvatarId, Locale, RoleId, RoleTeamBadge, TeamId } from '../types';
import { en, type TranslationKey } from './en';
import { vi } from './vi';

export type { TranslationKey };

const DICTIONARIES: Record<Locale, Record<TranslationKey, string>> = {
  en,
  vi,
};

export function t(
  locale: Locale,
  key: TranslationKey,
  params?: Record<string, string | number>,
): string {
  const template = DICTIONARIES[locale][key] ?? DICTIONARIES.en[key];
  if (!params) {
    return template;
  }
  return template.replace(/\{(\w+)\}/g, (match, token: string) => {
    if (Object.prototype.hasOwnProperty.call(params, token)) {
      return String(params[token]);
    }
    return match;
  });
}

export function formatVotes(locale: Locale, count: number): string {
  if (locale === 'en') {
    return count === 1 ? '1 vote' : `${count} votes`;
  }
  return `${count} vote`;
}

export function formatPlayerWord(locale: Locale, count: number): string {
  if (locale === 'en') {
    return count === 1 ? en['common.playerSingular'] : en['common.playerPlural'];
  }
  return vi['common.playerSingular'];
}

export function getRoleName(locale: Locale, role: RoleId): string {
  return t(locale, `roles.${role}.name` as TranslationKey);
}

export function getRoleTagline(locale: Locale, role: RoleId): string {
  return t(locale, `roles.${role}.tagline` as TranslationKey);
}

export function getRoleBody(locale: Locale, role: RoleId): string {
  return t(locale, `roles.${role}.body` as TranslationKey);
}

export function getTeamBadgeLabel(locale: Locale, badge: RoleTeamBadge): string {
  return t(locale, `team.${badge}` as TranslationKey);
}

export function getTeamName(locale: Locale, team: TeamId | 'copy'): string {
  return t(locale, `teamName.${team}` as TranslationKey);
}

export function getAvatarName(locale: Locale, avatar: AvatarId): string {
  return t(locale, `avatars.${avatar}` as TranslationKey);
}
