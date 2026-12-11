export type GamePhase = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'VICTORY' | 'GAME_OVER';

export type BodyDatasetState = 'title' | 'playing' | 'paused' | 'gameover';

export type EnemyKind = 'stalker' | 'sentinel' | 'rammer' | 'warden';

export type EnemyAIState = 'move' | 'windup' | 'active' | 'recover' | 'ko';

export type PickupKind = 'scrap' | 'vitality' | 'overcharge';

export interface Vec2 {
  x: number;
  y: number;
}

export interface ArenaConfig {
  width: number;
  height: number;
  wallMargin: number;
}

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  aimAngle: number;
  hp: number;
  maxHp: number;
  invulnTimer: number;
  hitFlashTimer: number;
  dashCooldown: number;
  dashMaxCooldown: number;
  dashTimer: number;
  dashDirX: number;
  dashDirY: number;
  pulseCooldown: number;
  pulseMaxCooldown: number;
  fireCooldown: number;
  overchargeTimer: number;
  walkPhase: number;
  scaleX: number;
  scaleY: number;
  recoilOffset: number;
}

export interface EnemyEntity {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  facing: number;
  aiState: EnemyAIState;
  stateTimer: number;
  attackCooldown: number;
  hasToken: boolean;
  hitFlashTimer: number;
  stunTimer: number;
  targetX: number;
  targetY: number;
  flankSign: number;
  walkPhase: number;
  scaleX: number;
  scaleY: number;
  koSpin: number;
  burstStep: number;
}

export interface ProjectileEntity {
  id: number;
  fromPlayer: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface PickupEntity {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  bobPhase: number;
}

export interface HazardVent {
  id: number;
  x: number;
  y: number;
  radius: number;
  cycleTimer: number;
  cyclePeriod: number;
  state: 'idle' | 'telegraph' | 'erupt';
  damageTickTimer: number;
}

export interface ShockwaveRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface WaveDefinition {
  wave: number;
  title: string;
  stalkers: number;
  sentinels: number;
  rammers: number;
  warden: number;
  maxConcurrent: number;
  attackTokenLimit: number;
  speedMultiplier: number;
  hazardCount: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  hp: number;
  maxHp: number;
  score: number;
  bestScore: number;
  combo: number;
  comboTimerRatio: number;
  wave: number;
  totalWaves: number;
  waveTitle: string;
  enemiesRemaining: number;
  bossHp: number;
  bossMaxHp: number;
  bossName: string;
  dashReadyRatio: number;
  pulseReadyRatio: number;
  overchargeActive: boolean;
  overchargeRatio: number;
  elapsedSeconds: number;
  kills: number;
  damageTaken: number;
  waveBannerText: string;
  muted: boolean;
}

export const ARENA: ArenaConfig = {
  width: 1200,
  height: 760,
  wallMargin: 44,
};

export const TOTAL_WAVES = 5;

export const WAVE_DEFINITIONS: WaveDefinition[] = [
  {
    wave: 1,
    title: 'Perimeter Breach',
    stalkers: 6,
    sentinels: 1,
    rammers: 0,
    warden: 0,
    maxConcurrent: 5,
    attackTokenLimit: 2,
    speedMultiplier: 1.0,
    hazardCount: 0,
  },
  {
    wave: 2,
    title: 'Crossfire Foundry',
    stalkers: 7,
    sentinels: 3,
    rammers: 1,
    warden: 0,
    maxConcurrent: 6,
    attackTokenLimit: 3,
    speedMultiplier: 1.06,
    hazardCount: 2,
  },
  {
    wave: 3,
    title: 'Iron Vanguard',
    stalkers: 8,
    sentinels: 3,
    rammers: 3,
    warden: 0,
    maxConcurrent: 7,
    attackTokenLimit: 3,
    speedMultiplier: 1.12,
    hazardCount: 3,
  },
  {
    wave: 4,
    title: 'Crucible Surge',
    stalkers: 10,
    sentinels: 4,
    rammers: 4,
    warden: 0,
    maxConcurrent: 8,
    attackTokenLimit: 4,
    speedMultiplier: 1.18,
    hazardCount: 4,
  },
  {
    wave: 5,
    title: 'The Forge Warden',
    stalkers: 6,
    sentinels: 2,
    rammers: 2,
    warden: 1,
    maxConcurrent: 7,
    attackTokenLimit: 4,
    speedMultiplier: 1.2,
    hazardCount: 4,
  },
];
