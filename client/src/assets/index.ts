import type { AvatarId, RoleId } from '../../../shared/types';

import wolfAvatar from './avatars/wolf.svg';
import moonAvatar from './avatars/moon.svg';
import starAvatar from './avatars/star.svg';
import sunAvatar from './avatars/sun.svg';
import leafAvatar from './avatars/leaf.svg';
import flameAvatar from './avatars/flame.svg';

import werewolfRole from './roles/werewolf.svg';
import minionRole from './roles/minion.svg';
import masonRole from './roles/mason.svg';
import seerRole from './roles/seer.svg';
import robberRole from './roles/robber.svg';
import troublemakerRole from './roles/troublemaker.svg';
import drunkRole from './roles/drunk.svg';
import insomniacRole from './roles/insomniac.svg';
import villagerRole from './roles/villager.svg';
import hunterRole from './roles/hunter.svg';
import tannerRole from './roles/tanner.svg';
import doppelgangerRole from './roles/doppelganger.svg';

import moonlitForest from './artworks/moonlit-forest.svg';
import villagePanorama from './artworks/village-panorama.svg';
import logoMoon from './logo-moon.svg';

export const AVATAR_ASSETS: Record<AvatarId, string> = {
  wolf: wolfAvatar,
  moon: moonAvatar,
  star: starAvatar,
  sun: sunAvatar,
  leaf: leafAvatar,
  flame: flameAvatar,
};

export const ROLE_ASSETS: Record<RoleId, string> = {
  werewolf: werewolfRole,
  minion: minionRole,
  mason: masonRole,
  seer: seerRole,
  robber: robberRole,
  troublemaker: troublemakerRole,
  drunk: drunkRole,
  insomniac: insomniacRole,
  villager: villagerRole,
  hunter: hunterRole,
  tanner: tannerRole,
  doppelganger: doppelgangerRole,
};

export const ARTWORK_ASSETS = {
  moonlitForest,
  villagePanorama,
} as const;

export const LOGO_MOON_ASSET = logoMoon;
