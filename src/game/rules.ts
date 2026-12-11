import {
  ARENA,
  type ArenaConfig,
  type BodyDatasetState,
  type EnemyEntity,
  type EnemyKind,
  type GamePhase,
  TOTAL_WAVES,
  WAVE_DEFINITIONS,
  type WaveDefinition,
} from './types';

export function phaseToBodyState(phase: GamePhase): BodyDatasetState {
  switch (phase) {
    case 'TITLE_MENU':
      return 'title';
    case 'PLAYING':
      return 'playing';
    case 'PAUSED':
      return 'paused';
    case 'VICTORY':
    case 'GAME_OVER':
      return 'gameover';
  }
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function clampDt(rawDt: number): number {
  if (!Number.isFinite(rawDt) || rawDt < 0) return 0;
  return Math.min(rawDt, 0.05);
}

export function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function circleIntersects(
  ax: number,
  ay: number,
  ar: number,
  bx: number,
  by: number,
  br: number,
): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const rSum = ar + br;
  return dx * dx + dy * dy <= rSum * rSum;
}

export function clampToArena(
  x: number,
  y: number,
  radius: number,
  arena: ArenaConfig = ARENA,
): { x: number; y: number; hitWall: boolean } {
  const minX = arena.wallMargin + radius;
  const maxX = arena.width - arena.wallMargin - radius;
  const minY = arena.wallMargin + radius;
  const maxY = arena.height - arena.wallMargin - radius;
  const clampedX = clamp(x, minX, maxX);
  const clampedY = clamp(y, minY, maxY);
  return {
    x: clampedX,
    y: clampedY,
    hitWall: clampedX !== x || clampedY !== y,
  };
}

/**
 * Computes effective damage against an enemy, factoring in the Bastion Rammer's
 * directional frontal brass shield (50% damage reduction when hit from the front).
 */
export function calculateDirectionalDamage(
  baseDamage: number,
  enemyKind: EnemyKind,
  enemyFacing: number,
  incomingDirX: number,
  incomingDirY: number,
  isStunned: boolean,
): { damage: number; shielded: boolean } {
  if (enemyKind !== 'rammer' || isStunned) {
    return { damage: baseDamage, shielded: false };
  }

  // Incoming projectile travels in (incomingDirX, incomingDirY), so the direction
  // from enemy toward the attacker is (-incomingDirX, -incomingDirY).
  const len = Math.hypot(incomingDirX, incomingDirY) || 1;
  const toAttackerX = -incomingDirX / len;
  const toAttackerY = -incomingDirY / len;
  const facingX = Math.cos(enemyFacing);
  const facingY = Math.sin(enemyFacing);
  const dot = facingX * toAttackerX + facingY * toAttackerY;

  if (dot > 0.45) {
    return {
      damage: Math.max(1, Math.round(baseDamage * 0.45)),
      shielded: true,
    };
  }
  return { damage: baseDamage, shielded: false };
}

export function computeComboMultiplier(combo: number): number {
  return Math.min(5, 1 + Math.floor(combo / 4));
}

export function computeKillScore(kind: EnemyKind, combo: number): number {
  const baseValues: Record<EnemyKind, number> = {
    stalker: 100,
    sentinel: 175,
    rammer: 250,
    warden: 1500,
  };
  return baseValues[kind] * computeComboMultiplier(combo);
}

export function getWaveDefinition(waveNumber: number): WaveDefinition {
  const idx = clamp(waveNumber - 1, 0, WAVE_DEFINITIONS.length - 1);
  return WAVE_DEFINITIONS[idx];
}

export function buildWaveQueue(waveNumber: number): EnemyKind[] {
  const def = getWaveDefinition(waveNumber);
  const queue: EnemyKind[] = [];
  if (def.warden > 0) {
    for (let i = 0; i < def.warden; i++) queue.push('warden');
  }
  const maxMix = Math.max(def.stalkers, def.sentinels, def.rammers);
  let s = def.stalkers;
  let sn = def.sentinels;
  let r = def.rammers;
  for (let i = 0; i < maxMix; i++) {
    if (s > 0) {
      queue.push('stalker');
      s--;
    }
    if (sn > 0) {
      queue.push('sentinel');
      sn--;
    }
    if (r > 0) {
      queue.push('rammer');
      r--;
    }
  }
  return queue;
}

export function countActiveAttackTokens(enemies: ReadonlyArray<Pick<EnemyEntity, 'hasToken' | 'aiState'>>): number {
  let count = 0;
  for (const e of enemies) {
    if (e.hasToken && e.aiState !== 'ko') {
      count++;
    }
  }
  return count;
}

export function canAcquireAttackToken(
  enemies: ReadonlyArray<Pick<EnemyEntity, 'hasToken' | 'aiState'>>,
  tokenLimit: number,
): boolean {
  return countActiveAttackTokens(enemies) < tokenLimit;
}

export function checkOutcome(params: {
  playerHp: number;
  currentWave: number;
  activeEnemyCount: number;
  pendingSpawnCount: number;
}): 'PLAYING' | 'VICTORY' | 'GAME_OVER' {
  if (params.playerHp <= 0) {
    return 'GAME_OVER';
  }
  if (
    params.currentWave >= TOTAL_WAVES &&
    params.activeEnemyCount === 0 &&
    params.pendingSpawnCount === 0
  ) {
    return 'VICTORY';
  }
  return 'PLAYING';
}

export function screenToWorldPoint(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  arena: ArenaConfig = ARENA,
): { x: number; y: number } {
  if (rect.width <= 0 || rect.height <= 0) {
    return { x: arena.width * 0.5, y: arena.height * 0.5 };
  }
  const normX = clamp((clientX - rect.left) / rect.width, 0, 1);
  const normY = clamp((clientY - rect.top) / rect.height, 0, 1);
  return {
    x: normX * arena.width,
    y: normY * arena.height,
  };
}
