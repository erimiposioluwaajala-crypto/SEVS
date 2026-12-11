export interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  drag: number;
  kind: 'spark' | 'smoke' | 'ember';
}

export class ParticlePool {
  public readonly slots: ParticleSlot[];
  private cursor = 0;

  constructor(capacity = 320) {
    this.slots = new Array<ParticleSlot>(capacity);
    for (let i = 0; i < capacity; i++) {
      this.slots[i] = {
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 3,
        life: 0,
        maxLife: 0.3,
        color: '#f4a261',
        drag: 4,
        kind: 'spark',
      };
    }
  }

  public clear(): void {
    for (let i = 0; i < this.slots.length; i++) {
      this.slots[i].active = false;
    }
    this.cursor = 0;
  }

  public spawn(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    maxLife: number,
    color: string,
    kind: 'spark' | 'smoke' | 'ember' = 'spark',
    drag = 5,
  ): void {
    const slot = this.slots[this.cursor];
    this.cursor = (this.cursor + 1) % this.slots.length;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vx = vx;
    slot.vy = vy;
    slot.size = size;
    slot.life = maxLife;
    slot.maxLife = maxLife;
    slot.color = color;
    slot.kind = kind;
    slot.drag = drag;
  }

  public burst(
    x: number,
    y: number,
    count: number,
    speedMin: number,
    speedMax: number,
    color: string,
    size = 3.5,
    maxLife = 0.36,
    kind: 'spark' | 'smoke' | 'ember' = 'spark',
    dirAngle?: number,
    spread = Math.PI * 2,
  ): void {
    const baseAngle = dirAngle ?? 0;
    for (let i = 0; i < count; i++) {
      const a = baseAngle + (Math.random() - 0.5) * spread;
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      this.spawn(
        x,
        y,
        Math.cos(a) * spd,
        Math.sin(a) * spd,
        size * (0.75 + Math.random() * 0.5),
        maxLife * (0.75 + Math.random() * 0.45),
        color,
        kind,
        kind === 'smoke' ? 3 : 6,
      );
    }
  }

  public update(dt: number): void {
    for (let i = 0; i < this.slots.length; i++) {
      const p = this.slots[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp;
      p.vy *= damp;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  public draw(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < this.slots.length; i++) {
      const p = this.slots[i];
      if (!p.active) continue;
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = p.kind === 'smoke' ? alpha * 0.45 : alpha;
      ctx.fillStyle = p.color;
      if (p.kind === 'spark') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.atan2(p.vy, p.vx));
        const len = Math.max(p.size, Math.hypot(p.vx, p.vy) * 0.025 + p.size);
        ctx.fillRect(-len * 0.5, -p.size * 0.45, len, p.size * 0.9);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (p.kind === 'smoke' ? 1.5 - alpha * 0.5 : alpha * 0.6 + 0.4), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}
