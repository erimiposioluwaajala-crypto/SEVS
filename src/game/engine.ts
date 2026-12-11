import { SoundEngine } from './audio';
import { ParticlePool } from './particles';
import { type DashAfterimage, renderArenaFrame } from './renderer';
import {
  buildWaveQueue,
  calculateDirectionalDamage,
  canAcquireAttackToken,
  checkOutcome,
  circleIntersects,
  clamp,
  clampDt,
  clampToArena,
  computeKillScore,
  getWaveDefinition,
  normalizeAngle,
  phaseToBodyState,
} from './rules';
import {
  ARENA,
  type EnemyEntity,
  type EnemyKind,
  type GamePhase,
  type HazardVent,
  type HudSnapshot,
  type PickupEntity,
  type PlayerState,
  type ProjectileEntity,
  type ShockwaveRing,
  TOTAL_WAVES,
} from './types';

const BEST_SCORE_KEY = 'emberwatch_best_score';

function loadBestScore(): number {
  try {
    const raw = window.localStorage.getItem(BEST_SCORE_KEY);
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function saveBestScore(score: number): void {
  try {
    window.localStorage.setItem(BEST_SCORE_KEY, String(Math.round(score)));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export class EmberwatchEngine {
  private container: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private resizeObserver: ResizeObserver;
  private sound = new SoundEngine();
  private particles = new ParticlePool(320);

  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private hudSyncTimer = 0;

  private canvasWidth = 1280;
  private canvasHeight = 720;

  // Game State Machine
  private phase: GamePhase = 'TITLE_MENU';
  private simTime = 0;
  private realTime = 0;
  private elapsedRunSeconds = 0;
  private hitstopTimer = 0;
  private defeatBeatTimer = 0;
  private cameraTrauma = 0;
  private cameraX = 0;
  private cameraY = 0;

  // Entities & Run Counters
  private nextEntityId = 1;
  private player: PlayerState;
  private enemies: EnemyEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private pickups: PickupEntity[] = [];
  private hazards: HazardVent[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private afterimages: DashAfterimage[] = [];

  private score = 0;
  private bestScore = loadBestScore();
  private combo = 0;
  private comboTimer = 0;
  private kills = 0;
  private damageTaken = 0;

  // Wave Spawner
  private currentWave = 1;
  private pendingQueue: EnemyKind[] = [];
  private spawnTimer = 0;
  private waveClearDelay = 0;
  private waveBannerText = '';
  private waveBannerTimer = 0;

  // Input Hub
  private heldKeys = new Set<string>();
  private justPressedKeys = new Set<string>();
  private pointerDown = false;
  private pointerClientX = 0;
  private pointerClientY = 0;
  private hasPointerMoved = false;
  private aimWorldX = ARENA.width * 0.65;
  private aimWorldY = ARENA.height * 0.5;
  private dashBufferTimer = 0;
  private pulseBufferTimer = 0;
  private fireBufferTimer = 0;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'block w-full h-full cursor-crosshair';
    this.canvas.tabIndex = 0;
    this.canvas.setAttribute('aria-label', 'Emberwatch Tactical Foundry Arena');
    this.canvas.dataset.testid = 'game-canvas';
    this.container.appendChild(this.canvas);

    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = ctx;

    this.player = this.createInitialPlayer();
    this.setupTitleShowcase();
    this.syncBodyDatasetState();
    this.handleResize();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.bindEvents();
    this.emitHudSnapshot();
    this.startLoop();
  }

  private createInitialPlayer(): PlayerState {
    return {
      x: ARENA.width * 0.5,
      y: ARENA.height * 0.5,
      vx: 0,
      vy: 0,
      radius: 17,
      aimAngle: 0,
      hp: 5,
      maxHp: 5,
      invulnTimer: 0,
      hitFlashTimer: 0,
      dashCooldown: 0,
      dashMaxCooldown: 1.05,
      dashTimer: 0,
      dashDirX: 1,
      dashDirY: 0,
      pulseCooldown: 0,
      pulseMaxCooldown: 4.0,
      fireCooldown: 0,
      overchargeTimer: 0,
      walkPhase: 0,
      scaleX: 1,
      scaleY: 1,
      recoilOffset: 0,
    };
  }

  private setupTitleShowcase(): void {
    this.phase = 'TITLE_MENU';
    this.player = this.createInitialPlayer();
    this.enemies = [];
    this.projectiles = [];
    this.pickups = [];
    this.hazards = [];
    this.shockwaves = [];
    this.afterimages = [];
    this.particles.clear();

    // Populate peaceful ambient idling constructs around perimeter for the live camera pan
    const showcasePositions: Array<{ kind: EnemyKind; x: number; y: number }> = [
      { kind: 'stalker', x: 880, y: 240 },
      { kind: 'stalker', x: 960, y: 540 },
      { kind: 'sentinel', x: 990, y: 380 },
      { kind: 'rammer', x: 760, y: 600 },
    ];
    for (const s of showcasePositions) {
      const e = this.createEnemy(s.kind, s.x, s.y, 1);
      e.facing = Math.atan2(this.player.y - s.y, this.player.x - s.x);
      this.enemies.push(e);
    }
    this.syncBodyDatasetState();
  }

  public startNewGame(): void {
    this.clearAllInputs();
    this.phase = 'PLAYING';
    this.simTime = 0;
    this.elapsedRunSeconds = 0;
    this.hitstopTimer = 0;
    this.defeatBeatTimer = 0;
    this.cameraTrauma = 0;
    this.cameraX = 0;
    this.cameraY = 0;

    this.player = this.createInitialPlayer();
    this.enemies = [];
    this.projectiles = [];
    this.pickups = [];
    this.shockwaves = [];
    this.afterimages = [];
    this.particles.clear();

    this.score = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.kills = 0;
    this.damageTaken = 0;

    this.beginWave(1);
    this.syncBodyDatasetState();
    this.emitHudSnapshot();

    if (document.activeElement instanceof HTMLElement && document.activeElement !== this.canvas) {
      document.activeElement.blur();
    }
    this.canvas.focus({ preventScroll: true });
  }

  public togglePause(): void {
    if (this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
      this.clearAllInputs();
      this.syncBodyDatasetState();
      this.emitHudSnapshot();
    } else if (this.phase === 'PAUSED') {
      this.phase = 'PLAYING';
      this.clearAllInputs();
      this.syncBodyDatasetState();
      this.emitHudSnapshot();
      this.canvas.focus({ preventScroll: true });
    }
  }

  public returnToTitle(): void {
    this.clearAllInputs();
    this.setupTitleShowcase();
    this.emitHudSnapshot();
  }

  public toggleMute(): boolean {
    const muted = this.sound.toggleMute();
    this.emitHudSnapshot();
    return muted;
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  private beginWave(waveNum: number): void {
    this.currentWave = waveNum;
    const def = getWaveDefinition(waveNum);
    this.pendingQueue = buildWaveQueue(waveNum);
    this.spawnTimer = 0.65;
    this.waveClearDelay = 0;
    this.waveBannerText = `Wave ${waveNum} · ${def.title}`;
    this.waveBannerTimer = 2.6;

    // Configure arena steam/ember floor vents based on wave hazard density
    this.hazards = [];
    const ventPositions = [
      { x: ARENA.width * 0.3, y: ARENA.height * 0.3 },
      { x: ARENA.width * 0.7, y: ARENA.height * 0.7 },
      { x: ARENA.width * 0.7, y: ARENA.height * 0.3 },
      { x: ARENA.width * 0.3, y: ARENA.height * 0.7 },
    ];
    for (let i = 0; i < def.hazardCount && i < ventPositions.length; i++) {
      this.hazards.push({
        id: this.nextEntityId++,
        x: ventPositions[i].x,
        y: ventPositions[i].y,
        radius: 34,
        cycleTimer: 2.0 + i * 1.4,
        cyclePeriod: 6.5,
        state: 'idle',
        damageTickTimer: 0,
      });
    }
  }

  private createEnemy(kind: EnemyKind, x: number, y: number, speedMult: number): EnemyEntity {
    const stats: Record<EnemyKind, { radius: number; hp: number }> = {
      stalker: { radius: 15, hp: 30 },
      sentinel: { radius: 18, hp: 45 },
      rammer: { radius: 23, hp: 90 },
      warden: { radius: 38, hp: 520 },
    };
    const cfg = stats[kind];
    return {
      id: this.nextEntityId++,
      kind,
      x,
      y,
      vx: 0,
      vy: 0,
      radius: cfg.radius,
      hp: cfg.hp,
      maxHp: cfg.hp,
      facing: Math.atan2(this.player.y - y, this.player.x - x),
      aiState: 'move',
      stateTimer: 0.7 + Math.random() * 0.6,
      attackCooldown: (0.8 + Math.random() * 0.8) / speedMult,
      hasToken: false,
      hitFlashTimer: 0,
      stunTimer: 0,
      targetX: this.player.x,
      targetY: this.player.y,
      flankSign: Math.random() < 0.5 ? -1 : 1,
      walkPhase: Math.random() * Math.PI * 2,
      scaleX: 1,
      scaleY: 1,
      koSpin: 0,
      burstStep: 0,
    };
  }

  private spawnEnemyFromPerimeter(kind: EnemyKind): void {
    const def = getWaveDefinition(this.currentWave);
    const pad = ARENA.wallMargin + 44;
    let x = ARENA.width * 0.5;
    let y = pad;

    if (kind === 'warden') {
      // Spawn Forge Warden at top/side with clear distance from player
      x = this.player.x < ARENA.width * 0.5 ? ARENA.width - pad - 80 : pad + 80;
      y = ARENA.height * 0.5;
    } else {
      for (let attempt = 0; attempt < 8; attempt++) {
        const side = Math.floor(Math.random() * 4);
        if (side === 0) {
          x = pad + Math.random() * (ARENA.width - pad * 2);
          y = pad;
        } else if (side === 1) {
          x = ARENA.width - pad;
          y = pad + Math.random() * (ARENA.height - pad * 2);
        } else if (side === 2) {
          x = pad + Math.random() * (ARENA.width - pad * 2);
          y = ARENA.height - pad;
        } else {
          x = pad;
          y = pad + Math.random() * (ARENA.height - pad * 2);
        }
        if (Math.hypot(x - this.player.x, y - this.player.y) >= 250) break;
      }
    }

    const enemy = this.createEnemy(kind, x, y, def.speedMultiplier);
    this.enemies.push(enemy);
    this.particles.burst(x, y, 10, 40, 120, '#d4a359', 3.5, 0.35, 'smoke');
  }

  private handleResize(): void {
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvasWidth = w;
    this.canvasHeight = h;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return { x: ARENA.width * 0.5, y: ARENA.height * 0.5 };
    }
    const scale = Math.max(rect.width / ARENA.width, rect.height / ARENA.height);
    const drawW = ARENA.width * scale;
    const drawH = ARENA.height * scale;
    const offsetX = (rect.width - drawW) * 0.5;
    const offsetY = (rect.height - drawH) * 0.5;
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    const worldX = clamp((localX - offsetX) / scale - this.cameraX, ARENA.wallMargin, ARENA.width - ARENA.wallMargin);
    const worldY = clamp((localY - offsetY) / scale - this.cameraY, ARENA.wallMargin, ARENA.height - ARENA.wallMargin);
    return { x: worldX, y: worldY };
  }

  private clearAllInputs(): void {
    this.heldKeys.clear();
    this.justPressedKeys.clear();
    this.pointerDown = false;
    this.dashBufferTimer = 0;
    this.pulseBufferTimer = 0;
    this.fireBufferTimer = 0;
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      if (this.phase === 'PLAYING') {
        e.preventDefault();
      }
    }

    if (!this.heldKeys.has(code)) {
      this.justPressedKeys.add(code);
    }
    this.heldKeys.add(code);

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (this.phase === 'TITLE_MENU') {
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        this.startNewGame();
      }
      return;
    }

    if (this.phase === 'PLAYING' || this.phase === 'PAUSED') {
      if (code === 'Escape' || code === 'KeyP') {
        e.preventDefault();
        this.togglePause();
        return;
      }
      if (code === 'KeyR') {
        e.preventDefault();
        this.startNewGame();
        return;
      }
    }

    if ((this.phase === 'GAME_OVER' || this.phase === 'VICTORY') && (code === 'Enter' || code === 'KeyR')) {
      e.preventDefault();
      this.startNewGame();
      return;
    }

    if (this.phase === 'PLAYING') {
      if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
        this.dashBufferTimer = 0.12;
      }
      if (code === 'KeyE') {
        this.pulseBufferTimer = 0.12;
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.pointerClientX = e.clientX;
    this.pointerClientY = e.clientY;
    this.hasPointerMoved = true;
    const world = this.screenToWorld(e.clientX, e.clientY);
    this.aimWorldX = world.x;
    this.aimWorldY = world.y;
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.pointerClientX = e.clientX;
    this.pointerClientY = e.clientY;
    this.hasPointerMoved = true;
    const world = this.screenToWorld(e.clientX, e.clientY);
    this.aimWorldX = world.x;
    this.aimWorldY = world.y;

    if (this.phase !== 'PLAYING') return;
    if (e.button === 2) {
      this.pulseBufferTimer = 0.12;
    } else if (e.button === 0) {
      this.pointerDown = true;
      this.fireBufferTimer = 0.1;
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (e.button === 0) {
      this.pointerDown = false;
    }
  };

  private onContextMenu = (e: MouseEvent): void => {
    if (this.phase === 'PLAYING') {
      e.preventDefault();
    }
  };

  private onWindowBlur = (): void => {
    this.clearAllInputs();
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.clearAllInputs();
    }
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('contextmenu', this.onContextMenu);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    if (this.canvas.parentElement === this.container) {
      this.container.removeChild(this.canvas);
    }
  }

  private syncBodyDatasetState(): void {
    document.body.dataset.state = phaseToBodyState(this.phase);
  }

  private startLoop(): void {
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = clampDt(rawDt);

      this.update(dt);
      this.render();

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private update(dt: number): void {
    this.realTime += dt;

    if (this.phase === 'TITLE_MENU') {
      this.updateTitleShowcase(dt);
      this.justPressedKeys.clear();
      return;
    }

    if (this.phase !== 'PLAYING') {
      this.justPressedKeys.clear();
      return;
    }

    // Decay camera trauma & hit flashes even during hitstop
    this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 2.4);
    this.player.hitFlashTimer = Math.max(0, this.player.hitFlashTimer - dt);
    for (const e of this.enemies) {
      e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.justPressedKeys.clear();
      return;
    }

    // Brief dramatic beat on player defeat before Game Over modal locks
    if (this.defeatBeatTimer > 0) {
      this.defeatBeatTimer -= dt;
      this.particles.update(dt);
      this.updateShockwaves(dt);
      if (this.defeatBeatTimer <= 0) {
        this.phase = 'GAME_OVER';
        this.sound.playDefeat();
        this.clearAllInputs();
        this.syncBodyDatasetState();
        this.emitHudSnapshot();
      }
      this.justPressedKeys.clear();
      return;
    }

    this.simTime += dt;
    this.elapsedRunSeconds += dt;

    if (this.waveBannerTimer > 0) {
      this.waveBannerTimer = Math.max(0, this.waveBannerTimer - dt);
    }

    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.comboTimer = 0;
      }
    }

    this.updatePlayer(dt);
    this.updateWaveSpawner(dt);
    this.updateHazards(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updatePickups(dt);
    this.updateShockwaves(dt);
    this.updateAfterimages(dt);
    this.particles.update(dt);

    // Check win / loss conditions
    const activeAlive = this.enemies.filter((e) => e.aiState !== 'ko').length;
    const outcome = checkOutcome({
      playerHp: this.player.hp,
      currentWave: this.currentWave,
      activeEnemyCount: activeAlive,
      pendingSpawnCount: this.pendingQueue.length,
    });
    if (outcome === 'VICTORY') {
      this.phase = 'VICTORY';
      this.sound.playVictory();
      this.clearAllInputs();
      this.syncBodyDatasetState();
      this.emitHudSnapshot();
    }

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.08) {
      this.hudSyncTimer = 0;
      this.emitHudSnapshot();
    }

    this.justPressedKeys.clear();
  }

  private updateTitleShowcase(dt: number): void {
    // Gentle orbital camera pan placing central astrolabe in right-center showcase region
    this.cameraX = Math.sin(this.realTime * 0.25) * 18 + 90;
    this.cameraY = Math.cos(this.realTime * 0.19) * 12;

    // Ambient embers rising from corner braziers
    if (Math.random() < dt * 12) {
      const m = ARENA.wallMargin + 22;
      const corners = [
        { x: m, y: m },
        { x: ARENA.width - m, y: m },
        { x: m, y: ARENA.height - m },
        { x: ARENA.width - m, y: ARENA.height - m },
      ];
      const c = corners[Math.floor(Math.random() * corners.length)];
      this.particles.spawn(
        c.x + (Math.random() - 0.5) * 14,
        c.y + (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 24,
        -25 - Math.random() * 35,
        2.6,
        0.9,
        '#f4a261',
        'ember',
        1.5,
      );
    }

    // Gently patrol showcase enemies in place
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      const orbit = this.realTime * 0.6 + i * 1.4;
      e.x += Math.cos(orbit) * 18 * dt;
      e.y += Math.sin(orbit) * 18 * dt;
      e.walkPhase += 2.5 * dt;
      e.facing = normalizeAngle(Math.atan2(this.player.y - e.y, this.player.x - e.x));
    }
    this.player.aimAngle = Math.sin(this.realTime * 0.45) * 0.35 - 0.15;
    this.particles.update(dt);
  }

  private updatePlayer(dt: number): void {
    const p = this.player;

    if (this.hasPointerMoved) {
      const world = this.screenToWorld(this.pointerClientX, this.pointerClientY);
      this.aimWorldX = world.x;
      this.aimWorldY = world.y;
    }

    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.pulseCooldown = Math.max(0, p.pulseCooldown - dt);
    p.fireCooldown = Math.max(0, p.fireCooldown - dt);
    p.overchargeTimer = Math.max(0, p.overchargeTimer - dt);

    this.dashBufferTimer = Math.max(0, this.dashBufferTimer - dt);
    this.pulseBufferTimer = Math.max(0, this.pulseBufferTimer - dt);
    this.fireBufferTimer = Math.max(0, this.fireBufferTimer - dt);

    // Exponentially damp squash-and-stretch and weapon recoil
    const spring = Math.exp(-14 * dt);
    p.scaleX = 1 + (p.scaleX - 1) * spring;
    p.scaleY = 1 + (p.scaleY - 1) * spring;
    p.recoilOffset *= Math.exp(-18 * dt);

    // Movement intent
    let moveX = 0;
    let moveY = 0;
    if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) moveY -= 1;
    if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) moveY += 1;
    if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) moveX -= 1;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) moveX += 1;

    const moveLen = Math.hypot(moveX, moveY);
    if (moveLen > 0) {
      moveX /= moveLen;
      moveY /= moveLen;
    }

    p.aimAngle = Math.atan2(this.aimWorldY - p.y, this.aimWorldX - p.x);

    // Buffered Kinetic Dash
    if (this.dashBufferTimer > 0 && p.dashCooldown <= 0 && p.dashTimer <= 0) {
      this.dashBufferTimer = 0;
      p.dashTimer = 0.16;
      p.dashCooldown = p.dashMaxCooldown;
      p.invulnTimer = Math.max(p.invulnTimer, 0.2);
      if (moveLen > 0) {
        p.dashDirX = moveX;
        p.dashDirY = moveY;
      } else {
        p.dashDirX = Math.cos(p.aimAngle);
        p.dashDirY = Math.sin(p.aimAngle);
      }
      p.scaleX = 1.28;
      p.scaleY = 0.76;
      this.sound.playDash();
      this.particles.burst(p.x, p.y, 10, 80, 210, '#2ec4b6', 3.4, 0.28, 'spark', Math.atan2(-p.dashDirY, -p.dashDirX), 1.1);
    }

    // Buffered Aether Pulse Shockwave
    if (this.pulseBufferTimer > 0 && p.pulseCooldown <= 0) {
      this.pulseBufferTimer = 0;
      p.pulseCooldown = p.pulseMaxCooldown;
      this.triggerAetherPulse();
    }

    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      const dashSpeed = 720;
      p.vx = p.dashDirX * dashSpeed;
      p.vy = p.dashDirY * dashSpeed;
      if (Math.random() < 0.75) {
        this.afterimages.push({
          x: p.x,
          y: p.y,
          angle: p.aimAngle,
          life: 0.18,
          maxLife: 0.18,
        });
      }
    } else {
      const targetSpeed = p.overchargeTimer > 0 ? 315 : 275;
      const accel = 18;
      p.vx += (moveX * targetSpeed - p.vx) * Math.min(1, accel * dt);
      p.vy += (moveY * targetSpeed - p.vy) * Math.min(1, accel * dt);
    }

    const prevX = p.x;
    const prevY = p.y;
    const clamped = clampToArena(p.x + p.vx * dt, p.y + p.vy * dt, p.radius);
    p.x = clamped.x;
    p.y = clamped.y;
    if (clamped.hitWall && p.dashTimer > 0) {
      p.dashTimer = 0;
      p.scaleX = 0.84;
      p.scaleY = 1.18;
    }

    // Distance-synced gait bob
    const distMoved = Math.hypot(p.x - prevX, p.y - prevY);
    p.walkPhase += distMoved * 0.11;

    // Subtle look-ahead camera toward cursor
    const targetCamX = clamp((ARENA.width * 0.5 - this.aimWorldX) * 0.045, -24, 24);
    const targetCamY = clamp((ARENA.height * 0.5 - this.aimWorldY) * 0.045, -18, 18);
    this.cameraX += (targetCamX - this.cameraX) * Math.min(1, 8 * dt);
    this.cameraY += (targetCamY - this.cameraY) * Math.min(1, 8 * dt);

    // Firing Bolt Carbine (held mouse, buffered click, or KeyJ/Enter in play)
    const wantsFire = this.pointerDown || this.fireBufferTimer > 0;
    if (wantsFire && p.fireCooldown <= 0) {
      this.fireBufferTimer = 0;
      const isOvercharged = p.overchargeTimer > 0;
      p.fireCooldown = isOvercharged ? 0.105 : 0.165;
      p.recoilOffset = 5.5;
      p.scaleX = 0.92;
      p.scaleY = 1.08;

      const muzzleDist = 22;
      const mx = p.x + Math.cos(p.aimAngle) * muzzleDist;
      const my = p.y + Math.sin(p.aimAngle) * muzzleDist;
      const speed = isOvercharged ? 860 : 760;
      const dmg = isOvercharged ? 18 : 14;

      const angles = isOvercharged ? [p.aimAngle - 0.07, p.aimAngle, p.aimAngle + 0.07] : [p.aimAngle];
      for (const a of angles) {
        this.projectiles.push({
          id: this.nextEntityId++,
          fromPlayer: true,
          x: mx,
          y: my,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed,
          radius: isOvercharged ? 5.5 : 4.5,
          damage: dmg,
          life: 1.35,
          maxLife: 1.35,
          color: isOvercharged ? '#f4a261' : '#2ec4b6',
        });
      }

      this.sound.playShoot(isOvercharged);
      this.particles.burst(mx, my, 4, 90, 220, isOvercharged ? '#f4a261' : '#d4a359', 2.6, 0.18, 'spark', p.aimAngle, 0.65);
    }
  }

  private triggerAetherPulse(): void {
    const p = this.player;
    const pulseRadius = 195;
    this.shockwaves.push({
      x: p.x,
      y: p.y,
      radius: 18,
      maxRadius: pulseRadius,
      life: 0.34,
      maxLife: 0.34,
      color: '#2ec4b6',
    });
    this.sound.playShockwave();
    this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.32);

    // Deflect or clear nearby enemy projectiles
    let deflected = 0;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const b = this.projectiles[i];
      if (!b.fromPlayer && Math.hypot(b.x - p.x, b.y - p.y) <= pulseRadius) {
        b.fromPlayer = true;
        b.vx = -b.vx * 1.45;
        b.vy = -b.vy * 1.45;
        b.damage = 28;
        b.color = '#2ec4b6';
        b.life = 1.2;
        deflected++;
        this.particles.burst(b.x, b.y, 6, 60, 160, '#2ec4b6', 3, 0.25, 'spark');
      }
    }

    // Stun & push nearby enemies (breaks Bastion Rammer frontal shields!)
    let hitCount = 0;
    for (const e of this.enemies) {
      if (e.aiState === 'ko') continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= pulseRadius + e.radius) {
        hitCount++;
        const nx = dist > 0.01 ? dx / dist : 1;
        const ny = dist > 0.01 ? dy / dist : 0;
        const push = e.kind === 'warden' ? 140 : 320;
        e.vx += nx * push;
        e.vy += ny * push;
        e.stunTimer = e.kind === 'warden' ? 0.65 : 1.5;
        if (e.aiState === 'windup' || e.aiState === 'active') {
          e.aiState = 'move';
          e.hasToken = false;
        }
        this.damageEnemy(e, 14, nx, ny, true);
      }
    }

    if (hitCount >= 2 || deflected >= 2) {
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.045);
    }
  }

  private updateWaveSpawner(dt: number): void {
    const def = getWaveDefinition(this.currentWave);
    const activeAlive = this.enemies.filter((e) => e.aiState !== 'ko').length;

    if (this.pendingQueue.length > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0 && activeAlive < def.maxConcurrent) {
        const nextKind = this.pendingQueue.shift()!;
        this.spawnEnemyFromPerimeter(nextKind);
        this.spawnTimer = this.pendingQueue.length > 0 ? 1.15 : 0;
      }
    } else if (activeAlive === 0 && this.currentWave < TOTAL_WAVES) {
      // Wave cleared -> short breath before next wave + spawn repair pickup
      if (this.waveClearDelay === 0) {
        this.waveClearDelay = 1.6;
        this.sound.playWaveClear();
        this.waveBannerText = `Wave ${this.currentWave} Cleared`;
        this.waveBannerTimer = 1.5;
        this.spawnPickup(ARENA.width * 0.5, ARENA.height * 0.5, this.player.hp < this.player.maxHp ? 'vitality' : 'overcharge');
      } else {
        this.waveClearDelay -= dt;
        if (this.waveClearDelay <= 0) {
          this.beginWave(this.currentWave + 1);
        }
      }
    }
  }

  private updateHazards(dt: number): void {
    for (const h of this.hazards) {
      h.cycleTimer += dt;
      const phase = h.cycleTimer % h.cyclePeriod;
      if (phase < 3.4) {
        h.state = 'idle';
      } else if (phase < 4.7) {
        h.state = 'telegraph';
      } else {
        if (h.state !== 'erupt') {
          this.particles.burst(h.x, h.y, 12, 50, 140, '#e85d3f', 4, 0.4, 'ember');
        }
        h.state = 'erupt';
      }

      if (h.state === 'erupt') {
        h.damageTickTimer -= dt;
        if (
          h.damageTickTimer <= 0 &&
          circleIntersects(this.player.x, this.player.y, this.player.radius - 3, h.x, h.y, h.radius - 4)
        ) {
          h.damageTickTimer = 0.7;
          this.damagePlayer(1, this.player.x - h.x, this.player.y - h.y);
        }
      }
    }
  }

  private updateEnemies(dt: number): void {
    const def = getWaveDefinition(this.currentWave);
    const p = this.player;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];

      // Spring scale back toward 1
      const spring = Math.exp(-12 * dt);
      e.scaleX = 1 + (e.scaleX - 1) * spring;
      e.scaleY = 1 + (e.scaleY - 1) * spring;

      if (e.aiState === 'ko') {
        e.stateTimer -= dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.vx *= Math.exp(-6 * dt);
        e.vy *= Math.exp(-6 * dt);
        e.koSpin += dt * 11 * e.flankSign;
        if (e.stateTimer <= 0) {
          this.enemies.splice(i, 1);
        }
        continue;
      }

      if (e.stunTimer > 0) {
        e.stunTimer = Math.max(0, e.stunTimer - dt);
        e.vx *= Math.exp(-8 * dt);
        e.vy *= Math.exp(-8 * dt);
        const clamped = clampToArena(e.x + e.vx * dt, e.y + e.vy * dt, e.radius);
        e.x = clamped.x;
        e.y = clamped.y;
        continue;
      }

      e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const dirX = dx / dist;
      const dirY = dy / dist;
      const angleToPlayer = Math.atan2(dy, dx);

      if (e.kind === 'stalker') {
        this.stepStalkerAI(e, dt, dist, dirX, dirY, angleToPlayer, def.speedMultiplier, def.attackTokenLimit);
      } else if (e.kind === 'sentinel') {
        this.stepSentinelAI(e, dt, dist, dirX, dirY, angleToPlayer, def.speedMultiplier, def.attackTokenLimit);
      } else if (e.kind === 'rammer') {
        this.stepRammerAI(e, dt, dist, dirX, dirY, angleToPlayer, def.speedMultiplier, def.attackTokenLimit);
      } else if (e.kind === 'warden') {
        this.stepWardenAI(e, dt, dist, dirX, dirY, angleToPlayer, def.speedMultiplier);
      }

      // Soft separation between active enemies so crowds stay readable
      for (let j = i - 1; j >= 0; j--) {
        const o = this.enemies[j];
        if (o.aiState === 'ko') continue;
        const sdx = e.x - o.x;
        const sdy = e.y - o.y;
        const sDist = Math.hypot(sdx, sdy) || 0.01;
        const minDist = e.radius + o.radius + 4;
        if (sDist < minDist) {
          const push = (minDist - sDist) * 0.5;
          const nx = sdx / sDist;
          const ny = sdy / sDist;
          e.x += nx * push;
          e.y += ny * push;
          o.x -= nx * push;
          o.y -= ny * push;
        }
      }

      const prevX = e.x;
      const prevY = e.y;
      const clamped = clampToArena(e.x + e.vx * dt, e.y + e.vy * dt, e.radius);
      e.x = clamped.x;
      e.y = clamped.y;
      e.walkPhase += Math.hypot(e.x - prevX, e.y - prevY) * 0.12;

      // Rammer wall impact self-stun during active charge!
      if (e.kind === 'rammer' && e.aiState === 'active' && clamped.hitWall) {
        e.aiState = 'recover';
        e.hasToken = false;
        e.stunTimer = 1.25;
        e.vx = -Math.cos(e.facing) * 90;
        e.vy = -Math.sin(e.facing) * 90;
        e.scaleX = 0.78;
        e.scaleY = 1.24;
        this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.35);
        this.particles.burst(e.x, e.y, 14, 60, 180, '#d4a359', 4, 0.4, 'smoke');
        this.sound.playHit(false);
      }

      // Contact damage check
      if (circleIntersects(p.x, p.y, p.radius - 2, e.x, e.y, e.radius - 2)) {
        this.damagePlayer(1, p.x - e.x, p.y - e.y);
      }
    }
  }

  private stepStalkerAI(
    e: EnemyEntity,
    dt: number,
    dist: number,
    dirX: number,
    dirY: number,
    angleToPlayer: number,
    speedMult: number,
    tokenLimit: number,
  ): void {
    if (e.aiState === 'move') {
      // Weaving flank approach
      const perpX = -dirY * e.flankSign;
      const perpY = dirX * e.flankSign;
      const weave = Math.sin(this.simTime * 3.5 + e.id) * 0.42;
      const spd = 148 * speedMult;
      e.vx += ((dirX + perpX * weave) * spd - e.vx) * Math.min(1, 8 * dt);
      e.vy += ((dirY + perpY * weave) * spd - e.vy) * Math.min(1, 8 * dt);
      e.facing = angleToPlayer;

      if (dist < 140 && e.attackCooldown <= 0 && canAcquireAttackToken(this.enemies, tokenLimit)) {
        e.aiState = 'windup';
        e.hasToken = true;
        e.stateTimer = 0.34;
        e.targetX = this.player.x;
        e.targetY = this.player.y;
        e.vx *= 0.2;
        e.vy *= 0.2;
        e.scaleX = 0.85;
        e.scaleY = 1.15;
        this.sound.playTelegraph();
      }
    } else if (e.aiState === 'windup') {
      e.stateTimer -= dt;
      e.vx *= Math.exp(-10 * dt);
      e.vy *= Math.exp(-10 * dt);
      e.facing = Math.atan2(e.targetY - e.y, e.targetX - e.x);
      if (e.stateTimer <= 0) {
        e.aiState = 'active';
        e.stateTimer = 0.24;
        e.vx = Math.cos(e.facing) * 390 * speedMult;
        e.vy = Math.sin(e.facing) * 390 * speedMult;
        e.scaleX = 1.24;
        e.scaleY = 0.78;
      }
    } else if (e.aiState === 'active') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.aiState = 'recover';
        e.hasToken = false;
        e.stateTimer = 0.42;
        e.attackCooldown = 1.25 / speedMult;
      }
    } else if (e.aiState === 'recover') {
      e.stateTimer -= dt;
      e.vx *= Math.exp(-8 * dt);
      e.vy *= Math.exp(-8 * dt);
      if (e.stateTimer <= 0) {
        e.aiState = 'move';
      }
    }
  }

  private stepSentinelAI(
    e: EnemyEntity,
    dt: number,
    dist: number,
    dirX: number,
    dirY: number,
    angleToPlayer: number,
    speedMult: number,
    tokenLimit: number,
  ): void {
    if (e.aiState === 'move') {
      // Kiter policy: keep 230–320px standoff distance and strafe
      const perpX = -dirY * e.flankSign;
      const perpY = dirX * e.flankSign;
      let radial = 0;
      if (dist < 210) radial = -1;
      else if (dist > 340) radial = 0.8;

      const spd = 105 * speedMult;
      e.vx += ((dirX * radial + perpX * 0.75) * spd - e.vx) * Math.min(1, 6 * dt);
      e.vy += ((dirY * radial + perpY * 0.75) * spd - e.vy) * Math.min(1, 6 * dt);
      e.facing = angleToPlayer;

      if (dist <= 460 && e.attackCooldown <= 0 && canAcquireAttackToken(this.enemies, tokenLimit)) {
        e.aiState = 'windup';
        e.hasToken = true;
        e.stateTimer = 0.58;
        e.vx = 0;
        e.vy = 0;
        this.sound.playTelegraph();
      }
    } else if (e.aiState === 'windup') {
      e.stateTimer -= dt;
      // Track player smoothly during early windup, lock aim in final 0.2s
      if (e.stateTimer > 0.2) {
        e.facing = angleToPlayer;
      }
      if (e.stateTimer <= 0) {
        this.fireEnemyProjectile(e.x, e.y, e.facing, 340 * speedMult, 1, 6.5);
        e.aiState = 'recover';
        e.hasToken = false;
        e.stateTimer = 0.5;
        e.attackCooldown = 2.0 / speedMult;
        e.scaleX = 0.85;
        e.scaleY = 1.15;
      }
    } else if (e.aiState === 'recover') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.aiState = 'move';
      }
    }
  }

  private stepRammerAI(
    e: EnemyEntity,
    dt: number,
    dist: number,
    dirX: number,
    dirY: number,
    angleToPlayer: number,
    speedMult: number,
    tokenLimit: number,
  ): void {
    if (e.aiState === 'move') {
      const spd = 82 * speedMult;
      e.vx += (dirX * spd - e.vx) * Math.min(1, 5 * dt);
      e.vy += (dirY * spd - e.vy) * Math.min(1, 5 * dt);
      // Turn gradually so player can flank its frontal brass shield!
      const diff = normalizeAngle(angleToPlayer - e.facing);
      e.facing = normalizeAngle(e.facing + clamp(diff, -2.1 * dt, 2.1 * dt));

      if (dist < 330 && Math.abs(diff) < 0.35 && e.attackCooldown <= 0 && canAcquireAttackToken(this.enemies, tokenLimit)) {
        e.aiState = 'windup';
        e.hasToken = true;
        e.stateTimer = 0.56;
        e.vx = 0;
        e.vy = 0;
        e.scaleX = 0.82;
        e.scaleY = 1.18;
        this.sound.playTelegraph();
      }
    } else if (e.aiState === 'windup') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.aiState = 'active';
        e.stateTimer = 0.55;
        const chargeSpeed = 470 * speedMult;
        e.vx = Math.cos(e.facing) * chargeSpeed;
        e.vy = Math.sin(e.facing) * chargeSpeed;
        e.scaleX = 1.25;
        e.scaleY = 0.78;
      }
    } else if (e.aiState === 'active') {
      e.stateTimer -= dt;
      if (Math.random() < 0.55) {
        this.particles.spawn(e.x, e.y, -e.vx * 0.15, -e.vy * 0.15, 4, 0.25, '#8e96a0', 'smoke');
      }
      if (e.stateTimer <= 0) {
        e.aiState = 'recover';
        e.hasToken = false;
        e.stateTimer = 0.7;
        e.attackCooldown = 2.4 / speedMult;
      }
    } else if (e.aiState === 'recover') {
      e.stateTimer -= dt;
      e.vx *= Math.exp(-8 * dt);
      e.vy *= Math.exp(-8 * dt);
      if (e.stateTimer <= 0) {
        e.aiState = 'move';
      }
    }
  }

  private stepWardenAI(
    e: EnemyEntity,
    dt: number,
    dist: number,
    dirX: number,
    dirY: number,
    angleToPlayer: number,
    speedMult: number,
  ): void {
    if (e.aiState === 'move') {
      const spd = 72 * speedMult;
      e.vx += (dirX * spd - e.vx) * Math.min(1, 4 * dt);
      e.vy += (dirY * spd - e.vy) * Math.min(1, 4 * dt);
      e.facing = angleToPlayer;

      if (e.attackCooldown <= 0) {
        e.aiState = 'windup';
        e.hasToken = true;
        e.stateTimer = 0.72;
        e.vx *= 0.2;
        e.vy *= 0.2;
        this.sound.playTelegraph();
      }
    } else if (e.aiState === 'windup') {
      e.stateTimer -= dt;
      e.vx *= Math.exp(-8 * dt);
      e.vy *= Math.exp(-8 * dt);
      e.facing = angleToPlayer;
      if (e.stateTimer <= 0) {
        e.aiState = 'active';
        e.stateTimer = 0.35;
        e.burstStep = (e.burstStep + 1) % 2;

        // Slam shockwave ring
        this.shockwaves.push({
          x: e.x,
          y: e.y,
          radius: 26,
          maxRadius: 175,
          life: 0.32,
          maxLife: 0.32,
          color: '#e85d3f',
        });
        this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.38);

        if (dist <= 175) {
          this.damagePlayer(1, this.player.x - e.x, this.player.y - e.y);
        }

        // Radial volley of ember orbs
        const count = e.burstStep === 0 ? 10 : 6;
        const spread = e.burstStep === 0 ? Math.PI * 2 : Math.PI * 0.9;
        const startA = e.burstStep === 0 ? this.simTime : angleToPlayer - spread * 0.5;
        for (let k = 0; k < count; k++) {
          const a = startA + (count > 1 ? (k / (e.burstStep === 0 ? count : count - 1)) * spread : 0);
          this.fireEnemyProjectile(e.x, e.y, a, 285 * speedMult, 1, 7);
        }
      }
    } else if (e.aiState === 'active') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.aiState = 'recover';
        e.hasToken = false;
        e.stateTimer = 0.55;
        e.attackCooldown = 2.0 / speedMult;
      }
    } else if (e.aiState === 'recover') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.aiState = 'move';
      }
    }
  }

  private fireEnemyProjectile(
    x: number,
    y: number,
    angle: number,
    speed: number,
    damage: number,
    radius: number,
  ): void {
    this.projectiles.push({
      id: this.nextEntityId++,
      fromPlayer: false,
      x: x + Math.cos(angle) * 20,
      y: y + Math.sin(angle) * 20,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius,
      damage,
      life: 3.0,
      maxLife: 3.0,
      color: '#e85d3f',
    });
  }

  private updateProjectiles(dt: number): void {
    const m = ARENA.wallMargin;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const b = this.projectiles[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;

      if (
        b.life <= 0 ||
        b.x < m ||
        b.x > ARENA.width - m ||
        b.y < m ||
        b.y > ARENA.height - m
      ) {
        this.particles.burst(b.x, b.y, 4, 40, 120, b.color, 2.5, 0.2, 'spark');
        this.projectiles.splice(i, 1);
        continue;
      }

      if (b.fromPlayer) {
        let hit = false;
        for (const e of this.enemies) {
          if (e.aiState === 'ko') continue;
          if (circleIntersects(b.x, b.y, b.radius, e.x, e.y, e.radius)) {
            const len = Math.hypot(b.vx, b.vy) || 1;
            const res = calculateDirectionalDamage(
              b.damage,
              e.kind,
              e.facing,
              b.vx / len,
              b.vy / len,
              e.stunTimer > 0,
            );
            this.damageEnemy(e, res.damage, b.vx / len, b.vy / len, !res.shielded);
            if (res.shielded) {
              this.particles.burst(b.x, b.y, 7, 90, 200, '#d4a359', 3, 0.24, 'spark', Math.atan2(-b.vy, -b.vx), 1.2);
              this.sound.playHit(true);
            }
            hit = true;
            break;
          }
        }
        if (hit) {
          this.projectiles.splice(i, 1);
        }
      } else {
        if (circleIntersects(b.x, b.y, b.radius, this.player.x, this.player.y, this.player.radius - 2)) {
          this.damagePlayer(b.damage, b.vx, b.vy);
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  private damageEnemy(
    e: EnemyEntity,
    amount: number,
    dirX: number,
    dirY: number,
    playStandardHitSound: boolean,
  ): void {
    if (e.aiState === 'ko') return;
    e.hp -= amount;
    e.hitFlashTimer = 0.055;
    e.scaleX = 0.88;
    e.scaleY = 1.14;
    const kb = e.kind === 'warden' ? 40 : e.kind === 'rammer' ? 85 : 170;
    e.vx += dirX * kb;
    e.vy += dirY * kb;

    this.particles.burst(e.x, e.y, 5, 70, 190, '#f4a261', 3, 0.25, 'spark', Math.atan2(dirY, dirX), 1.4);

    if (e.hp <= 0) {
      e.hp = 0;
      e.aiState = 'ko';
      e.hasToken = false;
      e.stateTimer = 0.34;
      e.vx = dirX * 260;
      e.vy = dirY * 260;

      const isHeavy = e.kind === 'rammer' || e.kind === 'warden';
      this.hitstopTimer = Math.max(this.hitstopTimer, isHeavy ? 0.065 : 0.032);
      this.cameraTrauma = Math.min(1, this.cameraTrauma + (isHeavy ? 0.45 : 0.22));
      this.sound.playKill(isHeavy);

      this.particles.burst(e.x, e.y, isHeavy ? 26 : 14, 80, 290, '#e85d3f', 4.2, 0.45, 'spark');
      this.particles.burst(e.x, e.y, isHeavy ? 10 : 5, 30, 110, '#8e96a0', 5.5, 0.48, 'smoke');

      this.combo += 1;
      this.comboTimer = 4.2;
      this.kills += 1;
      const gained = computeKillScore(e.kind, this.combo);
      this.score += gained;
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        saveBestScore(this.bestScore);
      }

      // Drop pickups
      if (e.kind === 'rammer') {
        this.spawnPickup(e.x, e.y, this.player.hp < this.player.maxHp ? 'vitality' : 'overcharge');
      } else if (Math.random() < 0.42) {
        this.spawnPickup(e.x, e.y, Math.random() < 0.22 ? 'overcharge' : 'scrap');
      }

      this.emitHudSnapshot();
    } else if (playStandardHitSound) {
      this.sound.playHit(false);
    }
  }

  private damagePlayer(amount: number, knockX: number, knockY: number): void {
    const p = this.player;
    if (p.invulnTimer > 0 || p.dashTimer > 0 || this.defeatBeatTimer > 0) return;

    p.hp = Math.max(0, p.hp - amount);
    this.damageTaken += amount;
    p.invulnTimer = 0.95;
    p.hitFlashTimer = 0.09;
    this.combo = 0;
    this.comboTimer = 0;

    const len = Math.hypot(knockX, knockY) || 1;
    p.vx += (knockX / len) * 280;
    p.vy += (knockY / len) * 280;
    p.scaleX = 1.25;
    p.scaleY = 0.78;

    this.hitstopTimer = 0.06;
    this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.58);
    this.sound.playPlayerHurt();
    this.particles.burst(p.x, p.y, 18, 90, 260, '#e85d3f', 3.8, 0.38, 'spark');

    if (p.hp <= 0) {
      this.defeatBeatTimer = 0.52;
    }
    this.emitHudSnapshot();
  }

  private spawnPickup(x: number, y: number, kind: PickupEntity['kind']): void {
    const a = Math.random() * Math.PI * 2;
    this.pickups.push({
      id: this.nextEntityId++,
      kind,
      x,
      y,
      vx: Math.cos(a) * 65,
      vy: Math.sin(a) * 65,
      radius: kind === 'scrap' ? 9 : 12,
      life: 14,
      bobPhase: Math.random() * Math.PI * 2,
    });
  }

  private updatePickups(dt: number): void {
    const p = this.player;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const item = this.pickups[i];
      item.life -= dt;
      if (item.life <= 0) {
        this.pickups.splice(i, 1);
        continue;
      }

      item.vx *= Math.exp(-6 * dt);
      item.vy *= Math.exp(-6 * dt);

      const dx = p.x - item.x;
      const dy = p.y - item.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 135 && dist > 0.01) {
        // Magnetic pull
        const pull = 360 * (1 - dist / 135) + 120;
        item.x += (dx / dist) * pull * dt;
        item.y += (dy / dist) * pull * dt;
      } else {
        item.x += item.vx * dt;
        item.y += item.vy * dt;
      }

      if (circleIntersects(p.x, p.y, p.radius + 6, item.x, item.y, item.radius)) {
        if (item.kind === 'vitality') {
          p.hp = Math.min(p.maxHp, p.hp + 1);
        } else if (item.kind === 'overcharge') {
          p.overchargeTimer = 6.0;
        } else {
          this.score += 50;
          if (this.score > this.bestScore) {
            this.bestScore = this.score;
            saveBestScore(this.bestScore);
          }
        }
        this.sound.playPickup();
        this.particles.burst(item.x, item.y, 8, 50, 140, item.kind === 'vitality' ? '#2ec4b6' : '#f4a261', 3, 0.28, 'spark');
        this.pickups.splice(i, 1);
        this.emitHudSnapshot();
      }
    }
  }

  private updateShockwaves(dt: number): void {
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const r = this.shockwaves[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      const progress = 1 - r.life / r.maxLife;
      r.radius = 18 + (r.maxRadius - 18) * (1 - Math.pow(1 - progress, 3));
    }
  }

  private updateAfterimages(dt: number): void {
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].life -= dt;
      if (this.afterimages[i].life <= 0) {
        this.afterimages.splice(i, 1);
      }
    }
  }

  private render(): void {
    const shakeMag = this.cameraTrauma * this.cameraTrauma * 14;
    const shakeOffsetX = shakeMag > 0 ? (Math.random() * 2 - 1) * shakeMag : 0;
    const shakeOffsetY = shakeMag > 0 ? (Math.random() * 2 - 1) * shakeMag : 0;

    renderArenaFrame(this.ctx, this.canvasWidth, this.canvasHeight, {
      phase: this.phase,
      time: this.phase === 'TITLE_MENU' ? this.realTime : this.simTime,
      cameraX: this.cameraX,
      cameraY: this.cameraY,
      shakeOffsetX,
      shakeOffsetY,
      aimWorldX: this.aimWorldX,
      aimWorldY: this.aimWorldY,
      player: this.player,
      enemies: this.enemies,
      projectiles: this.projectiles,
      pickups: this.pickups,
      hazards: this.hazards,
      shockwaves: this.shockwaves,
      afterimages: this.afterimages,
      particles: this.particles,
    });
  }

  private emitHudSnapshot(): void {
    const def = getWaveDefinition(this.currentWave);
    const boss = this.enemies.find((e) => e.kind === 'warden' && e.aiState !== 'ko');
    const activeAlive = this.enemies.filter((e) => e.aiState !== 'ko').length;

    this.onHudUpdate({
      phase: this.phase,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      score: Math.round(this.score),
      bestScore: Math.round(this.bestScore),
      combo: this.combo,
      comboTimerRatio: clamp(this.comboTimer / 4.2, 0, 1),
      wave: this.currentWave,
      totalWaves: TOTAL_WAVES,
      waveTitle: def.title,
      enemiesRemaining: activeAlive + this.pendingQueue.length,
      bossHp: boss ? Math.round(boss.hp) : 0,
      bossMaxHp: boss ? Math.round(boss.maxHp) : 0,
      bossName: 'The Forge Warden',
      dashReadyRatio: clamp(1 - this.player.dashCooldown / this.player.dashMaxCooldown, 0, 1),
      pulseReadyRatio: clamp(1 - this.player.pulseCooldown / this.player.pulseMaxCooldown, 0, 1),
      overchargeActive: this.player.overchargeTimer > 0,
      overchargeRatio: clamp(this.player.overchargeTimer / 6.0, 0, 1),
      elapsedSeconds: Math.round(this.elapsedRunSeconds),
      kills: this.kills,
      damageTaken: this.damageTaken,
      waveBannerText: this.waveBannerTimer > 0 ? this.waveBannerText : '',
      muted: this.sound.isMuted(),
    });
  }
}
