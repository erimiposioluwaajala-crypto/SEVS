import { ParticlePool } from './particles';
import {
  ARENA,
  type EnemyEntity,
  type GamePhase,
  type HazardVent,
  type PickupEntity,
  type PlayerState,
  type ProjectileEntity,
  type ShockwaveRing,
} from './types';

export interface DashAfterimage {
  x: number;
  y: number;
  angle: number;
  life: number;
  maxLife: number;
}

export interface RenderContextState {
  phase: GamePhase;
  time: number;
  cameraX: number;
  cameraY: number;
  shakeOffsetX: number;
  shakeOffsetY: number;
  aimWorldX: number;
  aimWorldY: number;
  player: PlayerState;
  enemies: EnemyEntity[];
  projectiles: ProjectileEntity[];
  pickups: PickupEntity[];
  hazards: HazardVent[];
  shockwaves: ShockwaveRing[];
  afterimages: DashAfterimage[];
  particles: ParticlePool;
}

export function renderArenaFrame(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  state: RenderContextState,
): void {
  ctx.save();

  // Outer rampart stone fill so camera pan/shake never exposes a void gap
  ctx.fillStyle = '#2a303a';
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  // Scale arena cleanly to fill viewport while maintaining aspect ratio
  const scaleX = canvasWidth / ARENA.width;
  const scaleY = canvasHeight / ARENA.height;
  const scale = Math.max(scaleX, scaleY);
  const drawW = ARENA.width * scale;
  const drawH = ARENA.height * scale;
  const offsetX = (canvasWidth - drawW) * 0.5;
  const offsetY = (canvasHeight - drawH) * 0.5;

  ctx.translate(
    offsetX + (state.cameraX + state.shakeOffsetX) * scale,
    offsetY + (state.cameraY + state.shakeOffsetY) * scale,
  );
  ctx.scale(scale, scale);

  drawFoundryFloor(ctx, state.time);
  drawHazardVents(ctx, state.hazards, state.time);
  drawEnemyTelegraphs(ctx, state.enemies, state.time);
  drawPickups(ctx, state.pickups, state.time);
  drawShockwaves(ctx, state.shockwaves);
  drawAfterimages(ctx, state.afterimages);
  drawEnemies(ctx, state.enemies, state.time);
  drawPlayer(ctx, state.player, state.time);
  drawProjectiles(ctx, state.projectiles);
  state.particles.draw(ctx);
  drawArenaWallsAndBraziers(ctx, state.time);

  if (state.phase === 'PLAYING') {
    drawAimReticle(ctx, state.aimWorldX, state.aimWorldY, state.player.overchargeTimer > 0);
  }

  ctx.restore();

  // Subtle low-HP peripheral vignette during active play
  if (state.phase === 'PLAYING' && state.player.hp <= 2) {
    const pulse = 0.2 + 0.1 * Math.sin(state.time * 6);
    const grad = ctx.createRadialGradient(
      canvasWidth * 0.5,
      canvasHeight * 0.5,
      Math.min(canvasWidth, canvasHeight) * 0.32,
      canvasWidth * 0.5,
      canvasHeight * 0.5,
      Math.max(canvasWidth, canvasHeight) * 0.72,
    );
    grad.addColorStop(0, 'rgba(232, 93, 63, 0)');
    grad.addColorStop(1, `rgba(210, 58, 36, ${state.player.hp === 1 ? pulse + 0.15 : pulse * 0.65})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  }
}

let cachedStaticArena: HTMLCanvasElement | null = null;

function getStaticArenaLayer(): HTMLCanvasElement {
  if (cachedStaticArena) return cachedStaticArena;
  const offscreen = document.createElement('canvas');
  offscreen.width = ARENA.width;
  offscreen.height = ARENA.height;
  const octx = offscreen.getContext('2d');
  if (!octx) return offscreen;

  const m = ARENA.wallMargin;
  const innerW = ARENA.width - m * 2;
  const innerH = ARENA.height - m * 2;

  // Base warm charcoal limestone slab
  octx.fillStyle = '#1e232b';
  octx.fillRect(m, m, innerW, innerH);

  // Masonry tile grid
  const tileSize = 80;
  octx.strokeStyle = 'rgba(212, 163, 89, 0.065)';
  octx.lineWidth = 1;
  octx.beginPath();
  for (let x = m; x <= ARENA.width - m; x += tileSize) {
    octx.moveTo(x, m);
    octx.lineTo(x, ARENA.height - m);
  }
  for (let y = m; y <= ARENA.height - m; y += tileSize) {
    octx.moveTo(m, y);
    octx.lineTo(ARENA.width - m, y);
  }
  octx.stroke();

  // Subtle checkerboard stone variation
  for (let gx = 0; gx < Math.ceil(innerW / tileSize); gx++) {
    for (let gy = 0; gy < Math.ceil(innerH / tileSize); gy++) {
      if ((gx + gy) % 2 === 0) {
        octx.fillStyle = 'rgba(255, 248, 232, 0.018)';
        octx.fillRect(m + gx * tileSize + 1, m + gy * tileSize + 1, tileSize - 2, tileSize - 2);
      }
    }
  }

  // Central Foundry Brass Astrolabe static glow & rings
  const cx = ARENA.width * 0.5;
  const cy = ARENA.height * 0.5;
  const glow = octx.createRadialGradient(cx, cy, 24, cx, cy, 210);
  glow.addColorStop(0, 'rgba(212, 163, 89, 0.13)');
  glow.addColorStop(0.6, 'rgba(212, 163, 89, 0.04)');
  glow.addColorStop(1, 'rgba(212, 163, 89, 0)');
  octx.fillStyle = glow;
  octx.beginPath();
  octx.arc(cx, cy, 210, 0, Math.PI * 2);
  octx.fill();

  octx.strokeStyle = 'rgba(212, 163, 89, 0.22)';
  octx.lineWidth = 2;
  octx.beginPath();
  octx.arc(cx, cy, 128, 0, Math.PI * 2);
  octx.stroke();

  octx.strokeStyle = 'rgba(212, 163, 89, 0.14)';
  octx.lineWidth = 1.5;
  octx.beginPath();
  octx.arc(cx, cy, 82, 0, Math.PI * 2);
  octx.stroke();

  // Stone rampart border
  octx.fillStyle = '#2a303a';
  octx.fillRect(0, 0, ARENA.width, m);
  octx.fillRect(0, ARENA.height - m, ARENA.width, m);
  octx.fillRect(0, 0, m, ARENA.height);
  octx.fillRect(ARENA.width - m, 0, m, ARENA.height);

  // Brass inner trim lip
  octx.strokeStyle = '#d4a359';
  octx.lineWidth = 3;
  octx.strokeRect(m, m, ARENA.width - m * 2, ARENA.height - m * 2);

  octx.strokeStyle = '#111419';
  octx.lineWidth = 2;
  octx.strokeRect(m - 4, m - 4, ARENA.width - (m - 4) * 2, ARENA.height - (m - 4) * 2);

  // Soft warm brazier radial glows baked into static arena layer
  const glowCorners = [
    { x: m + 22, y: m + 22 },
    { x: ARENA.width - m - 22, y: m + 22 },
    { x: m + 22, y: ARENA.height - m - 22 },
    { x: ARENA.width - m - 22, y: ARENA.height - m - 22 },
  ];
  for (const c of glowCorners) {
    const rad = octx.createRadialGradient(c.x, c.y, 4, c.x, c.y, 118);
    rad.addColorStop(0, 'rgba(244, 162, 97, 0.32)');
    rad.addColorStop(0.45, 'rgba(244, 162, 97, 0.11)');
    rad.addColorStop(1, 'rgba(244, 162, 97, 0)');
    octx.fillStyle = rad;
    octx.beginPath();
    octx.arc(c.x, c.y, 118, 0, Math.PI * 2);
    octx.fill();
  }

  cachedStaticArena = offscreen;
  return offscreen;
}

function drawFoundryFloor(ctx: CanvasRenderingContext2D, time: number): void {
  // Extended stone surround outside ARENA bounds for pan/shake safety
  ctx.fillStyle = '#2a303a';
  ctx.fillRect(-240, -240, ARENA.width + 480, ARENA.height + 480);

  ctx.drawImage(getStaticArenaLayer(), 0, 0);

  // Slowly rotating compass marks
  const cx = ARENA.width * 0.5;
  const cy = ARENA.height * 0.5;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(time * 0.08);
  ctx.strokeStyle = 'rgba(212, 163, 89, 0.2)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 86, Math.sin(a) * 86);
    ctx.lineTo(Math.cos(a) * 124, Math.sin(a) * 124);
    ctx.stroke();
  }
  ctx.restore();
}

function drawArenaWallsAndBraziers(ctx: CanvasRenderingContext2D, time: number): void {
  const m = ARENA.wallMargin;
  const corners = [
    { x: m + 22, y: m + 22 },
    { x: ARENA.width - m - 22, y: m + 22 },
    { x: m + 22, y: ARENA.height - m - 22 },
    { x: ARENA.width - m - 22, y: ARENA.height - m - 22 },
  ];
  for (let i = 0; i < corners.length; i++) {
    const c = corners[i];
    const flicker = 0.9 + Math.sin(time * 7 + i * 2.1) * 0.1;

    // Brazier bowl
    ctx.fillStyle = '#3c434f';
    ctx.strokeStyle = '#d4a359';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c.x, c.y, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f4a261';
    ctx.beginPath();
    ctx.arc(c.x, c.y, 5.5 * flicker, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHazardVents(ctx: CanvasRenderingContext2D, hazards: HazardVent[], time: number): void {
  for (const h of hazards) {
    ctx.save();
    ctx.translate(h.x, h.y);

    // Recessed grate base
    ctx.fillStyle = '#15181e';
    ctx.strokeStyle = '#474f5c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Grate bars
    ctx.strokeStyle = '#2d333d';
    ctx.lineWidth = 3;
    for (let offset = -h.radius * 0.55; offset <= h.radius * 0.55; offset += 12) {
      const halfSpan = Math.sqrt(Math.max(0, h.radius * h.radius - offset * offset)) - 4;
      ctx.beginPath();
      ctx.moveTo(-halfSpan, offset);
      ctx.lineTo(halfSpan, offset);
      ctx.stroke();
    }

    if (h.state === 'telegraph') {
      const pulse = 0.45 + 0.35 * Math.sin(time * 20);
      ctx.strokeStyle = `rgba(232, 93, 63, ${pulse + 0.2})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, h.radius + 4, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = `rgba(232, 93, 63, ${pulse * 0.35})`;
      ctx.beginPath();
      ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
      ctx.fill();
    } else if (h.state === 'erupt') {
      const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, h.radius + 8);
      grad.addColorStop(0, 'rgba(255, 220, 140, 0.92)');
      grad.addColorStop(0.6, 'rgba(232, 93, 63, 0.72)');
      grad.addColorStop(1, 'rgba(232, 93, 63, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, h.radius + 8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}

function drawEnemyTelegraphs(ctx: CanvasRenderingContext2D, enemies: EnemyEntity[], time: number): void {
  for (const e of enemies) {
    if (e.aiState !== 'windup') continue;

    if (e.kind === 'sentinel') {
      // Aim sightline laser telegraph
      ctx.save();
      const pulse = 0.5 + 0.4 * Math.sin(time * 28);
      ctx.strokeStyle = `rgba(232, 93, 63, ${pulse})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(e.x + Math.cos(e.facing) * 460, e.y + Math.sin(e.facing) * 460);
      ctx.stroke();
      ctx.restore();
    } else if (e.kind === 'rammer') {
      // Charge corridor telegraph
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(e.facing);
      ctx.fillStyle = 'rgba(232, 93, 63, 0.16)';
      ctx.strokeStyle = 'rgba(232, 93, 63, 0.78)';
      ctx.lineWidth = 2;
      ctx.fillRect(0, -e.radius, 340, e.radius * 2);
      ctx.strokeRect(0, -e.radius, 340, e.radius * 2);
      ctx.restore();
    } else if (e.kind === 'stalker') {
      // Lunge ring telegraph
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 162, 97, 0.8)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius + 9 + Math.sin(time * 24) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (e.kind === 'warden') {
      // Boss radial slam telegraph ring
      ctx.save();
      const progress = Math.max(0, Math.min(1, 1 - e.stateTimer / 0.72));
      ctx.strokeStyle = 'rgba(232, 93, 63, 0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(e.x, e.y, 175, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(232, 93, 63, 0.14)';
      ctx.beginPath();
      ctx.arc(e.x, e.y, 175 * progress, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

function drawPickups(ctx: CanvasRenderingContext2D, pickups: PickupEntity[], time: number): void {
  for (const p of pickups) {
    const bob = Math.sin(time * 5 + p.bobPhase) * 3;
    ctx.save();
    ctx.translate(p.x, p.y + bob);

    if (p.kind === 'vitality') {
      // Verdigris/Emerald repair heart core
      ctx.fillStyle = 'rgba(46, 196, 182, 0.22)';
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#2ec4b6';
      ctx.strokeStyle = '#111419';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f4efe6';
      ctx.fillRect(-5, -1.8, 10, 3.6);
      ctx.fillRect(-1.8, -5, 3.6, 10);
    } else if (p.kind === 'overcharge') {
      // Amber overcharge core
      ctx.fillStyle = 'rgba(244, 162, 97, 0.24)';
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 7, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(time * 2.5);
      ctx.fillStyle = '#f4a261';
      ctx.strokeStyle = '#111419';
      ctx.lineWidth = 2;
      ctx.fillRect(-p.radius * 0.78, -p.radius * 0.78, p.radius * 1.56, p.radius * 1.56);
      ctx.strokeRect(-p.radius * 0.78, -p.radius * 0.78, p.radius * 1.56, p.radius * 1.56);
    } else {
      // Brass scrap cog
      ctx.rotate(time * 2 + p.bobPhase);
      ctx.fillStyle = '#d4a359';
      ctx.strokeStyle = '#111419';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const rx = Math.cos(a) * p.radius;
        const ry = Math.sin(a) * p.radius;
        if (i === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }
}

function drawShockwaves(ctx: CanvasRenderingContext2D, rings: ShockwaveRing[]): void {
  for (const r of rings) {
    const alpha = Math.max(0, r.life / r.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 5 * alpha + 1.5;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawAfterimages(ctx: CanvasRenderingContext2D, afterimages: DashAfterimage[]): void {
  for (const a of afterimages) {
    const alpha = Math.max(0, a.life / a.maxLife) * 0.42;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(a.x, a.y);
    ctx.rotate(a.angle);
    ctx.fillStyle = '#2ec4b6';
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawEnemies(ctx: CanvasRenderingContext2D, enemies: EnemyEntity[], time: number): void {
  for (const e of enemies) {
    ctx.save();
    const isKo = e.aiState === 'ko';
    const koAlpha = isKo ? Math.max(0, e.stateTimer / 0.34) : 1;
    ctx.globalAlpha = koAlpha;

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.beginPath();
    ctx.ellipse(e.x, e.y + e.radius * 0.68, e.radius * 0.9, e.radius * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();

    const walkBob = Math.sin(e.walkPhase) * 2.2;
    ctx.translate(e.x, e.y + walkBob);
    ctx.rotate(isKo ? e.facing + e.koSpin : e.facing);
    ctx.scale(e.scaleX, e.scaleY);

    const flash = e.hitFlashTimer > 0;

    if (e.kind === 'stalker') {
      // Nimble obsidian & vermilion bladed drone
      ctx.fillStyle = flash ? '#fff6e8' : '#2a2e38';
      ctx.strokeStyle = '#101216';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(e.radius + 4, 0);
      ctx.lineTo(-e.radius * 0.7, -e.radius * 0.85);
      ctx.lineTo(-e.radius * 0.35, 0);
      ctx.lineTo(-e.radius * 0.7, e.radius * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing ember eye
      ctx.fillStyle = flash ? '#ffffff' : e.aiState === 'windup' ? '#ffb703' : '#e85d3f';
      ctx.beginPath();
      ctx.arc(3, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.kind === 'sentinel') {
      // Hexagonal brass turret tripod
      ctx.fillStyle = flash ? '#fff6e8' : '#8d6e3f';
      ctx.strokeStyle = '#101216';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const px = Math.cos(a) * e.radius;
        const py = Math.sin(a) * e.radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Cannon barrel
      ctx.fillStyle = flash ? '#ffffff' : '#262b33';
      ctx.fillRect(2, -4.5, e.radius + 6, 9);
      ctx.strokeRect(2, -4.5, e.radius + 6, 9);

      // Core lens
      ctx.fillStyle = e.aiState === 'windup' ? '#ffcf5c' : '#e85d3f';
      ctx.beginPath();
      ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.kind === 'rammer') {
      // Heavy armored bull-construct with curved frontal brass shield
      ctx.fillStyle = flash ? '#fff6e8' : '#3a404c';
      ctx.strokeStyle = '#101216';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Rear exposed thermal core
      ctx.fillStyle = flash ? '#ffffff' : '#e85d3f';
      ctx.beginPath();
      ctx.arc(-e.radius * 0.45, 0, 6.5, 0, Math.PI * 2);
      ctx.fill();

      // Frontal directional brass shield arc
      if (e.stunTimer <= 0) {
        ctx.strokeStyle = flash ? '#ffffff' : '#d4a359';
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.arc(3, 0, e.radius + 1, -Math.PI * 0.42, Math.PI * 0.42);
        ctx.stroke();
      }
    } else if (e.kind === 'warden') {
      // Forge Warden Boss: multi-ring brass clockwork colossus
      ctx.fillStyle = flash ? '#fff6e8' : '#323742';
      ctx.strokeStyle = '#101216';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Rotating brass gear halo
      ctx.save();
      ctx.rotate(time * 1.4);
      ctx.strokeStyle = flash ? '#ffffff' : '#d4a359';
      ctx.lineWidth = 4;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (e.radius - 6), Math.sin(a) * (e.radius - 6));
        ctx.lineTo(Math.cos(a) * (e.radius + 7), Math.sin(a) * (e.radius + 7));
        ctx.stroke();
      }
      ctx.restore();

      // Twin cannons
      ctx.fillStyle = flash ? '#ffffff' : '#1f232b';
      ctx.fillRect(6, -15, e.radius + 4, 9);
      ctx.strokeRect(6, -15, e.radius + 4, 9);
      ctx.fillRect(6, 6, e.radius + 4, 9);
      ctx.strokeRect(6, 6, e.radius + 4, 9);

      // Molten furnace heart
      ctx.fillStyle = e.aiState === 'windup' ? '#ffdd75' : '#e85d3f';
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Small crisp HP bar above damaged non-boss enemies
    if (!isKo && e.kind !== 'warden' && e.hp < e.maxHp) {
      const barW = e.radius * 1.9;
      const barH = 4;
      const bx = e.x - barW * 0.5;
      const by = e.y - e.radius - 12;
      ctx.fillStyle = 'rgba(16, 18, 22, 0.85)';
      ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
      ctx.fillStyle = '#e85d3f';
      ctx.fillRect(bx, by, barW * Math.max(0, e.hp / e.maxHp), barH);
    }

    // Stun indicator
    if (!isKo && e.stunTimer > 0) {
      ctx.save();
      ctx.strokeStyle = '#2ec4b6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(e.x, e.y - e.radius - 16, 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
}

function drawPlayer(ctx: CanvasRenderingContext2D, p: PlayerState, time: number): void {
  // Blink subtly during post-damage i-frames (not during dash)
  if (p.invulnTimer > 0 && p.dashTimer <= 0 && Math.floor(time * 24) % 2 === 0) {
    ctx.globalAlpha = 0.45;
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 12, 16, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  const walkBob = Math.sin(p.walkPhase) * 2;
  ctx.save();
  ctx.translate(p.x, p.y + walkBob);
  ctx.rotate(p.aimAngle);
  ctx.scale(p.scaleX, p.scaleY);

  const flash = p.hitFlashTimer > 0;

  // Dash/Overcharge aura
  if (p.dashTimer > 0 || p.overchargeTimer > 0) {
    ctx.strokeStyle = p.dashTimer > 0 ? '#2ec4b6' : '#f4a261';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, p.radius + 6, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Brass bolt carbine barrel (with recoil kick)
  const rx = -p.recoilOffset;
  ctx.fillStyle = flash ? '#ffffff' : '#d4a359';
  ctx.strokeStyle = '#101216';
  ctx.lineWidth = 2.4;
  ctx.fillRect(4 + rx, -4.5, 21, 9);
  ctx.strokeRect(4 + rx, -4.5, 21, 9);

  // Shoulders / Mantle
  ctx.fillStyle = flash ? '#ffffff' : '#2d3744';
  ctx.beginPath();
  ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Verdigris Core Crest & Visor
  ctx.fillStyle = flash ? '#ffffff' : '#2ec4b6';
  ctx.beginPath();
  ctx.arc(4, 0, 6.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawProjectiles(ctx: CanvasRenderingContext2D, projectiles: ProjectileEntity[]): void {
  for (const b of projectiles) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(Math.atan2(b.vy, b.vx));

    if (b.fromPlayer) {
      // Brass/Verdigris bolt tracer
      ctx.fillStyle = b.color;
      ctx.strokeStyle = '#111419';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-8, -3.2, 16, 6.4, 3);
      ctx.fill();
      ctx.stroke();
    } else {
      // Enemy molten ember orb
      ctx.fillStyle = 'rgba(232, 93, 63, 0.32)';
      ctx.beginPath();
      ctx.arc(0, 0, b.radius + 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#e85d3f';
      ctx.strokeStyle = '#ffe5b4';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }
}

function drawAimReticle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  overcharged: boolean,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = overcharged ? '#f4a261' : '#f4efe6';
  ctx.lineWidth = 2;

  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.stroke();

  // Cross ticks
  ctx.beginPath();
  ctx.moveTo(-15, 0);
  ctx.lineTo(-7, 0);
  ctx.moveTo(7, 0);
  ctx.lineTo(15, 0);
  ctx.moveTo(0, -15);
  ctx.lineTo(0, -7);
  ctx.moveTo(0, 7);
  ctx.lineTo(0, 15);
  ctx.stroke();

  ctx.fillStyle = overcharged ? '#f4a261' : '#2ec4b6';
  ctx.beginPath();
  ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
