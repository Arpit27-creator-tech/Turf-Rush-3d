export type PowerUpType = 'color_bomb' | 'speed' | 'shield' | 'freeze' | 'magnet';

export interface PowerUpMeta {
  type: PowerUpType;
  label: string;
  shortLabel: string;
  color: string;
  duration: number; // 0 for instant bursts (color_bomb), >0 for timed HUD indicators
  description: string;
}

export const POWERUP_CATALOG: Record<PowerUpType, PowerUpMeta> = {
  color_bomb: {
    type: 'color_bomb',
    label: 'Color Bomb',
    shortLabel: 'BOMB',
    color: '#ec4899',
    duration: 0,
    description: 'Paints a 20-unit circle in your territory color',
  },
  speed: {
    type: 'speed',
    label: 'Speed Boost',
    shortLabel: 'SPEED',
    color: '#facc15',
    duration: 4.0,
    description: '+40% movement speed for 4s',
  },
  shield: {
    type: 'shield',
    label: 'Energy Shield',
    shortLabel: 'SHIELD',
    color: '#22d3ee',
    duration: 5.0,
    description: 'Trail immunity & head-on protection for 5s',
  },
  freeze: {
    type: 'freeze',
    label: 'Freeze Pulse',
    shortLabel: 'FREEZE',
    color: '#38bdf8',
    duration: 3.5,
    description: 'Slows nearby rivals within 45 units by 45% for 3.5s',
  },
  magnet: {
    type: 'magnet',
    label: 'Coin & Area Magnet',
    shortLabel: 'MAGNET',
    color: '#a855f7',
    duration: 6.0,
    description: 'Wider territory capture border & 2x coins for 6s',
  },
};

export const POWERUP_TYPES: readonly PowerUpType[] = [
  'color_bomb',
  'speed',
  'shield',
  'freeze',
  'magnet',
];

export const MAX_ACTIVE_POWERUPS = 7;
export const POWERUP_SPAWN_INTERVAL = 3.5;
export const POWERUP_PICKUP_RADIUS = 2.8;
export const COLOR_BOMB_WORLD_RADIUS = 20;
export const FREEZE_PULSE_RADIUS = 45;
export const SPEED_BOOST_MULT = 1.4;
export const FREEZE_SLOW_MULT = 0.55; // -45% movement speed

export interface ArenaPowerUp {
  id: number;
  type: PowerUpType;
  x: number;
  z: number;
  spawnTime: number;
}
