import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWaveQueue,
  calculateDirectionalDamage,
  canAcquireAttackToken,
  checkOutcome,
  circleIntersects,
  clampDt,
  clampToArena,
  computeComboMultiplier,
  computeKillScore,
  phaseToBodyState,
  screenToWorldPoint,
} from './rules';
import { ARENA, TOTAL_WAVES } from './types';

test('clampDt caps extreme frame deltas and rejects negatives', () => {
  assert.equal(clampDt(0.016), 0.016);
  assert.equal(clampDt(0.5), 0.05);
  assert.equal(clampDt(-0.2), 0);
  assert.equal(clampDt(Number.NaN), 0);
});

test('phaseToBodyState maps all game phases accurately', () => {
  assert.equal(phaseToBodyState('TITLE_MENU'), 'title');
  assert.equal(phaseToBodyState('PLAYING'), 'playing');
  assert.equal(phaseToBodyState('PAUSED'), 'paused');
  assert.equal(phaseToBodyState('VICTORY'), 'gameover');
  assert.equal(phaseToBodyState('GAME_OVER'), 'gameover');
});

test('circleIntersects detects touching and separated circles', () => {
  assert.equal(circleIntersects(0, 0, 10, 15, 0, 5), true);
  assert.equal(circleIntersects(0, 0, 10, 16, 0, 5), false);
});

test('clampToArena keeps entities inside arena walls and flags wall hits', () => {
  const inside = clampToArena(500, 400, 16, ARENA);
  assert.equal(inside.hitWall, false);
  assert.equal(inside.x, 500);

  const edge = clampToArena(10, -50, 16, ARENA);
  assert.equal(edge.hitWall, true);
  assert.equal(edge.x, ARENA.wallMargin + 16);
  assert.equal(edge.y, ARENA.wallMargin + 16);
});

test('Bastion Rammer frontal shield reduces front hits unless stunned', () => {
  // Rammer facing right (0 rad); projectile traveling left (-1, 0) hits its front
  const frontHit = calculateDirectionalDamage(10, 'rammer', 0, -1, 0, false);
  assert.equal(frontHit.shielded, true);
  assert.ok(frontHit.damage < 10);

  // Projectile traveling right (+1, 0) hits its rear unshielded
  const rearHit = calculateDirectionalDamage(10, 'rammer', 0, 1, 0, false);
  assert.equal(rearHit.shielded, false);
  assert.equal(rearHit.damage, 10);

  // Stunned rammer takes full frontal damage
  const stunnedFront = calculateDirectionalDamage(10, 'rammer', 0, -1, 0, true);
  assert.equal(stunnedFront.shielded, false);
  assert.equal(stunnedFront.damage, 10);
});

test('combo multiplier and kill score scale cleanly with cap', () => {
  assert.equal(computeComboMultiplier(0), 1);
  assert.equal(computeComboMultiplier(4), 2);
  assert.equal(computeComboMultiplier(20), 5);
  assert.equal(computeKillScore('stalker', 0), 100);
  assert.equal(computeKillScore('warden', 8), 1500 * 3);
});

test('attack token pool respects limit and ignores KO enemies', () => {
  const enemies = [
    { hasToken: true, aiState: 'windup' as const },
    { hasToken: true, aiState: 'ko' as const },
    { hasToken: false, aiState: 'move' as const },
  ];
  assert.equal(canAcquireAttackToken(enemies, 2), true);
  assert.equal(canAcquireAttackToken(enemies, 1), false);
});

test('buildWaveQueue includes warden on final wave and exact counts on wave 1', () => {
  const w1 = buildWaveQueue(1);
  assert.equal(w1.length, 7);
  assert.equal(w1.includes('warden'), false);

  const w5 = buildWaveQueue(TOTAL_WAVES);
  assert.equal(w5[0], 'warden');
});

test('checkOutcome identifies defeat and wave 5 victory', () => {
  assert.equal(
    checkOutcome({ playerHp: 0, currentWave: 2, activeEnemyCount: 3, pendingSpawnCount: 0 }),
    'GAME_OVER',
  );
  assert.equal(
    checkOutcome({ playerHp: 4, currentWave: TOTAL_WAVES, activeEnemyCount: 0, pendingSpawnCount: 0 }),
    'VICTORY',
  );
  assert.equal(
    checkOutcome({ playerHp: 4, currentWave: TOTAL_WAVES, activeEnemyCount: 1, pendingSpawnCount: 0 }),
    'PLAYING',
  );
});

test('screenToWorldPoint projects live DOM bounds accurately', () => {
  const pt = screenToWorldPoint(700, 400, { left: 100, top: 20, width: 1200, height: 760 }, ARENA);
  assert.equal(pt.x, 600);
  assert.equal(pt.y, 380);
});
