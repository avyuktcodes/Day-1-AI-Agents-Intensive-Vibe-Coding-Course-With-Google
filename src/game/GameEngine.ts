import {
  GameState,
  Player,
  Vector2,
  SpellType,
  Projectile,
  Enemy,
  EnemyType,
  Item,
  ItemType,
  Particle,
} from "../types";
import { audio } from "./AudioEngine";
import { CANVAS_WIDTH, CANVAS_HEIGHT, PLAYER_RADIUS, PLAYER_SPEED, SPELL_CONFIGS, MAX_MANA } from "./constants";

export class GameEngine {
  public canvas: HTMLCanvasElement;
  public ctx: CanvasRenderingContextDefault;
  
  public state: GameState = GameState.START;
  public score: number = 0;
  public level: number = 1;
  public lastTime: number = 0;
  public gameTimer: number = 0;
  
  public player!: Player;
  public projectiles: Projectile[] = [];
  public enemies: Enemy[] = [];
  public items: Item[] = [];
  public particles: Particle[] = [];
  
  public keys: Record<string, boolean> = {};
  public cameraShakeTime: number = 0;
  public cameraShakeMagnitude: number = 0;
  
  public bossActive: boolean = false;
  private spawnAccumulator: number = 0;
  private animationId: number = 0;
  
  // Callbacks for React
  public onStateChange: (state: GameState) => void = () => {};
  public onScoreChange: (score: number) => void = () => {};
  public onLevelUp: () => void = () => {};
  public onGameOver: (cause: string, score: number) => void = () => {};

  private idCounter = 0;
  
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d") as unknown as CanvasRenderingContextDefault; // Any
  }

  // Need custom type casting for native ctx
  private getContext(): CanvasRenderingContext2D {
    return this.canvas.getContext("2d")!;
  }

  public start() {
    this.player = {
      position: { x: CANVAS_WIDTH / 2, y: CANVAS_HEIGHT * 0.8 },
      radius: PLAYER_RADIUS,
      speed: PLAYER_SPEED,
      mana: 0,
      maxMana: MAX_MANA,
      spells: [SpellType.MAGIC_MISSILE],
      cooldowns: {
        [SpellType.MAGIC_MISSILE]: 0,
        [SpellType.FIREBALL]: 0,
        [SpellType.ICE_SHARD]: 0,
        [SpellType.LIGHTNING]: 0,
      },
      orbiters: 0,
      overdriveTimer: 0,
    };
    
    this.score = 0;
    this.level = 1;
    this.gameTimer = 0;
    this.projectiles = [];
    this.enemies = [];
    this.items = [];
    this.particles = [];
    this.bossActive = false;
    this.state = GameState.PLAYING;
    this.lastTime = performance.now();
    this.onStateChange(this.state);
    this.onScoreChange(this.score);
    
    if (this.animationId) cancelAnimationFrame(this.animationId);
    this.animationId = requestAnimationFrame(this.loop.bind(this));
  }
  
  public stop() {
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
    }
  }
  
  public selectSpell(spell: SpellType) {
    this.player.spells.push(spell);
    this.state = GameState.PLAYING;
    this.onStateChange(this.state);
    this.lastTime = performance.now();
    this.animationId = requestAnimationFrame(this.loop.bind(this));
  }

  private loop(time: number) {
    const dt = (time - this.lastTime) / 1000;
    this.lastTime = time;
    
    if (this.state === GameState.PLAYING) {
      if (dt < 0.1) { // Prevent spiral of death
        this.update(dt);
      }
      this.draw();
    }
    
    if (this.state !== GameState.GAME_OVER) {
      this.animationId = requestAnimationFrame(this.loop.bind(this));
    }
  }

  private update(dt: number) {
    this.gameTimer += dt;
    this.updatePlayer(dt);
    this.updateProjectiles(dt);
    this.updateEnemies(dt);
    this.updateItems(dt);
    this.updateParticles(dt);
    this.checkCollisions();
    this.spawnEnemies(dt);
    
    if (this.cameraShakeTime > 0) {
      this.cameraShakeTime -= dt;
    }
    
    // Check level up (every 500 score? Or boss death?) 
    // Wait, requirement: Boss every 5 levels. Let's make a level every 30 seconds
    const targetLevel = Math.floor(this.score / 500) + 1;
    if (targetLevel > this.level) {
      this.level = targetLevel;
      if (this.level % 5 === 0) {
        this.spawnBoss();
      } else {
        this.triggerLevelUp();
      }
    }
  }

  private updatePlayer(dt: number) {
    // Movement
    let dx = 0; let dy = 0;
    if (this.keys["ArrowUp"] || this.keys["w"]) dy -= 1;
    if (this.keys["ArrowDown"] || this.keys["s"]) dy += 1;
    if (this.keys["ArrowLeft"] || this.keys["a"]) dx -= 1;
    if (this.keys["ArrowRight"] || this.keys["d"]) dx += 1;
    
    if (dx !== 0 && dy !== 0) {
      const len = Math.sqrt(dx*dx + dy*dy);
      dx /= len;
      dy /= len;
    }
    
    this.player.position.x += dx * this.player.speed * dt;
    this.player.position.y += dy * this.player.speed * dt;
    
    // Clamp to canvas (bottom half)
    this.player.position.x = Math.max(this.player.radius, Math.min(CANVAS_WIDTH - this.player.radius, this.player.position.x));
    this.player.position.y = Math.max(CANVAS_HEIGHT / 2, Math.min(CANVAS_HEIGHT - this.player.radius, this.player.position.y));
    
    // Overdrive
    if (this.player.overdriveTimer > 0) {
      this.player.overdriveTimer -= dt;
    }
    
    // Nova
    if (this.keys["x"] || this.keys["X"]) {
      if (this.player.mana >= this.player.maxMana) {
        this.fireNova();
      }
    }
    
    // Orbiters shooting
    if (this.player.orbiters > 0) {
      this.player.cooldowns["ORBITER"] = (this.player.cooldowns["ORBITER"] || 0) - dt * 1000;
      if (this.player.cooldowns["ORBITER"] <= 0) {
        this.player.cooldowns["ORBITER"] = 1000; // 1s cooldown
        // Shoot pink beam from player position
        // Find nearest enemy
        let nearest = null;
        let minD = Infinity;
        for (const e of this.enemies) {
          const d = Math.hypot(e.position.x - this.player.position.x, e.position.y - this.player.position.y);
          if (d < minD) { minD = d; nearest = e; }
        }
        if (nearest) {
          const angle = Math.atan2(nearest.position.y - this.player.position.y, nearest.position.x - this.player.position.x);
          const speed = 400;
          this.spawnProjectile(this.player.position.x, this.player.position.y, Math.cos(angle)*speed, Math.sin(angle)*speed, 3, 10, SpellType.MAGIC_MISSILE, "#ff00ff", false);
        }
      }
    }
    
    // Auto-shooting
    const cooldownMultiplier = this.player.overdriveTimer > 0 ? 0.25 : 1;
    
    // Gather active unique spells to prevent concurrent modification issues but we don't remove from player.spells
    const activeSpells = Array.from(new Set(this.player.spells));
    
    for (const spell of activeSpells) {
      this.player.cooldowns[spell] -= dt * 1000;
      if (this.player.cooldowns[spell] <= 0) {
        this.fireSpell(spell);
        const count = this.player.spells.filter(s => s === spell).length;
        // Decrease cooldown based on count for stackable attack speed? 
        // Or just fire multiple? Let's reduce cooldown per stack.
        const baseCooldown = SPELL_CONFIGS[spell].cooldown;
        this.player.cooldowns[spell] = (baseCooldown / count) * cooldownMultiplier;
      }
    }
  }

  private fireSpell(spell: SpellType) {
    const pX = this.player.position.x;
    const pY = this.player.position.y - this.player.radius;
    const conf = SPELL_CONFIGS[spell];
    
    audio.playShoot();
    
    if (spell === SpellType.MAGIC_MISSILE) {
      this.spawnProjectile(pX, pY, 0, -conf.speed, conf.radius, conf.damage, spell, conf.color, false);
    } else if (spell === SpellType.FIREBALL) {
      this.spawnProjectile(pX, pY, 0, -conf.speed, conf.radius, conf.damage, spell, conf.color, false);
    } else if (spell === SpellType.ICE_SHARD) {
      this.spawnProjectile(pX, pY, -conf.speed * 0.5, -conf.speed * 0.866, conf.radius, conf.damage, spell, conf.color, false);
      this.spawnProjectile(pX, pY, conf.speed * 0.5, -conf.speed * 0.866, conf.radius, conf.damage, spell, conf.color, false);
    } else if (spell === SpellType.LIGHTNING) {
      // Find nearest enemy to auto-target
      let nearest = null;
      let minD = Infinity;
      for (const e of this.enemies) {
        const d = Math.hypot(e.position.x - pX, e.position.y - pY);
        if (d < minD) { minD = d; nearest = e; }
      }
      if (nearest) {
        const angle = Math.atan2(nearest.position.y - pY, nearest.position.x - pX);
        this.spawnProjectile(pX, pY, Math.cos(angle)*conf.speed, Math.sin(angle)*conf.speed, conf.radius, conf.damage, spell, conf.color, false, 2);
      } else {
        this.spawnProjectile(pX, pY, 0, -conf.speed, conf.radius, conf.damage, spell, conf.color, false, 2);
      }
    }
  }

  private fireNova() {
    this.player.mana = 0;
    audio.playNova();
    this.shakeCamera(0.5, 15);
    
    // Destroy all basic enemies
    for (const e of this.enemies) {
      if (e.type !== EnemyType.VOID_SENTINEL) {
        e.health -= 500;
      } else {
        e.health -= 150;
      }
    }
    
    // Nova visual particles
    for (let i = 0; i < 30; i++) {
       const a = (Math.PI * 2 * i) / 30;
       this.particles.push({
         position: { ...this.player.position },
         velocity: { x: Math.cos(a) * 400, y: Math.sin(a) * 400 },
         radius: 4,
         color: "#06b6d4",
         alpha: 1,
         decay: 1.5,
         markedForDeletion: false
       });
    }
  }

  private spawnProjectile(px: number, py: number, vx: number, vy: number, r: number, dmg: number, type: SpellType, col: string, isEnemy: boolean, chainCount: number = 0) {
    this.projectiles.push({
       id: `p${this.idCounter++}`,
       position: { x: px, y: py },
       velocity: { x: vx, y: vy },
       radius: r,
       damage: dmg,
       type,
       color: col,
       isEnemy,
       markedForDeletion: false,
       chainCount
    });
  }

  private updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.position.x += p.velocity.x * dt;
      p.position.y += p.velocity.y * dt;
      
      if (p.position.y < -50 || p.position.y > CANVAS_HEIGHT + 50 || p.position.x < -50 || p.position.x > CANVAS_WIDTH + 50) {
        p.markedForDeletion = true;
      }
      
      if (p.markedForDeletion) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateEnemies(dt: number) {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.stateTimer += dt;
      
      if (e.type === EnemyType.SHADOW_SKULL) {
        e.position.y += e.velocity.y * dt;
        e.position.x += Math.sin((this.gameTimer - e.spawnTime) * 3) * 100 * dt;
      } else if (e.type === EnemyType.CORRUPTED_CRYSTAL) {
        // Dash logic
        if (e.stateTimer < 1.0) {
          e.position.y += 20 * dt; // Slow rotation approach
        } else if (e.stateTimer < 1.2) {
          e.position.y += 400 * dt; // Dash
        } else {
          e.stateTimer = 0; // Reset
        }
      } else if (e.type === EnemyType.VOID_SENTINEL) {
        // Boss sweeps horizontal
        e.position.x += Math.cos(this.gameTimer * 2) * 150 * dt;
        if (e.position.y < 100) e.position.y += 50 * dt;
        
        // Shoot
        if (e.stateTimer > 2.0) {
           e.stateTimer = 0;
           this.bossShoot(e);
        }
      }
      
      if (e.health <= 0) {
         this.enemyDie(e);
         e.markedForDeletion = true;
      }
      
      if (e.markedForDeletion || e.position.y > CANVAS_HEIGHT + 100) {
        this.enemies.splice(i, 1);
      }
    }
  }
  
  private bossShoot(boss: Enemy) {
    const rays = 8 + Math.floor(this.level / 2);
    for (let i = 0; i < rays; i++) {
       const a = (Math.PI * 2 * i) / rays;
       const speed = 150;
       this.spawnProjectile(boss.position.x, boss.position.y, Math.cos(a)*speed, Math.sin(a)*speed, 6, 10, SpellType.FIREBALL, "#ff0055", true);
    }
  }

  private enemyDie(e: Enemy) {
    audio.playShatter();
    this.score += e.maxHealth;
    this.onScoreChange(this.score);
    this.shakeCamera(0.2, e.type === EnemyType.VOID_SENTINEL ? 20 : 5);
    
    // Spawn particles
    const cnt = e.type === EnemyType.VOID_SENTINEL ? 40 : 10;
    for (let i=0; i<cnt; i++) {
       const a = Math.random() * Math.PI * 2;
       const speed = Math.random() * 150 + 50;
       this.particles.push({
         position: { ...e.position },
         velocity: { x: Math.cos(a)*speed, y: Math.sin(a)*speed },
         radius: Math.random() * 3 + 1,
         color: e.color,
         alpha: 1,
         decay: Math.random() * 1 + 0.5,
         markedForDeletion: false
       });
    }
    
    // Drops
    if (e.type === EnemyType.VOID_SENTINEL) {
       this.items.push({ id: `i${this.idCounter++}`, type: ItemType.PRISMATIC_GEM, position: { ...e.position }, radius: 10, color: "#ff00ff", magnetize: false, markedForDeletion: false});
       this.bossActive = false;
       this.triggerLevelUp();
    } else {
       if (Math.random() < 0.15) {
         this.items.push({ id: `i${this.idCounter++}`, type: ItemType.ARCANE_OVERDRIVE, position: { ...e.position }, radius: 8, color: "#ffd700", magnetize: false, markedForDeletion: false});
       } else {
         this.items.push({ id: `i${this.idCounter++}`, type: ItemType.MANA_GEM, position: { ...e.position }, radius: 6, color: "#06b6d4", magnetize: false, markedForDeletion: false});
       }
    }
  }

  private updateItems(dt: number) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      item.position.y += 50 * dt; // Fall down
      
      const dist = Math.hypot(this.player.position.x - item.position.x, this.player.position.y - item.position.y);
      if (dist < 150) item.magnetize = true;
      
      if (item.magnetize) {
         const angle = Math.atan2(this.player.position.y - item.position.y, this.player.position.x - item.position.x);
         item.position.x += Math.cos(angle) * 300 * dt;
         item.position.y += Math.sin(angle) * 300 * dt;
      }
      
      if (dist < this.player.radius + item.radius) {
        // Collect
        audio.playHit();
        if (item.type === ItemType.MANA_GEM) {
           this.player.mana = Math.min(this.player.maxMana, this.player.mana + 5);
        } else if (item.type === ItemType.ARCANE_OVERDRIVE) {
           this.player.overdriveTimer = 6.0;
           audio.playOverdrive();
        } else if (item.type === ItemType.PRISMATIC_GEM) {
           this.player.orbiters += 1;
        }
        item.markedForDeletion = true;
      }
      
      if (item.position.y > CANVAS_HEIGHT + 50 || item.markedForDeletion) {
         this.items.splice(i, 1);
      }
    }
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.position.x += p.velocity.x * dt;
      p.position.y += p.velocity.y * dt;
      p.alpha -= p.decay * dt;
      if (p.alpha <= 0) this.particles.splice(i, 1);
    }
  }

  private checkCollisions() {
    for (const p of this.projectiles) {
      if (p.isEnemy) {
        // Orbital absorb
        let absorbed = false;
        if (this.player.orbiters > 0) {
           // simple circle check for orbiters approx
           const d = Math.hypot(p.position.x - this.player.position.x, p.position.y - this.player.position.y);
           if (d < this.player.radius + 30) {
              absorbed = true;
           }
        }
        
        if (!absorbed && Math.hypot(this.player.position.x - p.position.x, this.player.position.y - p.position.y) < this.player.radius + p.radius) {
           this.gameOver("Hit by dark magic");
        }
      } else {
        for (const e of this.enemies) {
          if (Math.hypot(e.position.x - p.position.x, e.position.y - p.position.y) < e.radius + p.radius) {
             e.health -= p.damage;
             p.markedForDeletion = true;
             audio.playHit();
             // Fireball strict splash
             if (p.type === SpellType.FIREBALL) {
                // AoE
                for (const e2 of this.enemies) {
                   if (e !== e2 && !e2.markedForDeletion && Math.hypot(e2.position.x - p.position.x, e2.position.y - p.position.y) < 60) {
                      e2.health -= p.damage * 0.5;
                   }
                }
             }
             if (p.type === SpellType.ICE_SHARD) {
                e.velocity.y *= 0.6; // slow
             }
             if (p.type === SpellType.LIGHTNING && p.chainCount && p.chainCount > 0) {
                // Find next nearest enemy
                let nearest = null;
                let minD = Infinity;
                for (const e2 of this.enemies) {
                   if (e !== e2 && !e2.markedForDeletion) {
                      const d = Math.hypot(e2.position.x - e.position.x, e2.position.y - e.position.y);
                      if (d < minD && d < 200) { minD = d; nearest = e2; }
                   }
                }
                if (nearest) {
                   const angle = Math.atan2(nearest.position.y - e.position.y, nearest.position.x - e.position.x);
                   const conf = SPELL_CONFIGS[SpellType.LIGHTNING];
                   this.spawnProjectile(e.position.x, e.position.y, Math.cos(angle)*conf.speed, Math.sin(angle)*conf.speed, conf.radius, p.damage, SpellType.LIGHTNING, conf.color, false, p.chainCount - 1);
                }
             }
             break;
          }
        }
      }
    }
    
    // Player collision with enemy body
    for (const e of this.enemies) {
       if (Math.hypot(this.player.position.x - e.position.x, this.player.position.y - e.position.y) < this.player.radius + e.radius) {
          this.gameOver(`Rammed by ${e.type}`);
       }
    }
  }

  private spawnEnemies(dt: number) {
    if (this.bossActive) return;
    
    const rate = 1.0 / (this.level * 0.5 + 0.5);
    this.spawnAccumulator += dt;
    if (this.spawnAccumulator > rate) {
        this.spawnAccumulator = 0;
        const healthMult = 1 + (this.level * 0.2);
        
        // Random
        if (Math.random() < 0.3) {
           this.enemies.push({
              id: `e${this.idCounter++}`, type: EnemyType.CORRUPTED_CRYSTAL, color: "#6b21a8",
              position: { x: Math.random() * (CANVAS_WIDTH - 40) + 20, y: -20 },
              velocity: { x: 0, y: 0 },
              radius: 12, health: 30 * healthMult, maxHealth: 30 * healthMult,
              markedForDeletion: false, spawnTime: this.gameTimer, stateTimer: 0
           });
        } else {
           this.enemies.push({
              id: `e${this.idCounter++}`, type: EnemyType.SHADOW_SKULL, color: "#9ca3af",
              position: { x: Math.random() * (CANVAS_WIDTH - 40) + 20, y: -20 },
              velocity: { x: 0, y: 50 },
              radius: 10, health: 15 * healthMult, maxHealth: 15 * healthMult,
              markedForDeletion: false, spawnTime: this.gameTimer, stateTimer: 0
           });
        }
    }
  }

  private spawnBoss() {
    this.bossActive = true;
    this.shakeCamera(1.0, 10);
    this.enemies = [{
      id: "BOSS", type: EnemyType.VOID_SENTINEL, color: "#991b1b",
      position: { x: CANVAS_WIDTH / 2, y: -50 },
      velocity: { x: 0, y: 0 },
      radius: 40, health: 500 * this.level, maxHealth: 500 * this.level,
      markedForDeletion: false, spawnTime: this.gameTimer, stateTimer: 0
    }];
  }

  private triggerLevelUp() {
    this.state = GameState.LEVEL_UP;
    cancelAnimationFrame(this.animationId);
    audio.playLevelUp();
    this.onStateChange(this.state);
    this.onLevelUp();
  }

  private gameOver(cause: string) {
    this.state = GameState.GAME_OVER;
    cancelAnimationFrame(this.animationId);
    this.onStateChange(this.state);
    
    // Save HS
    const hs = parseInt(localStorage.getItem("arcane_hs") || "0");
    if (this.score > hs) localStorage.setItem("arcane_hs", this.score.toString());
    
    this.onGameOver(cause, this.score);
  }

  private shakeCamera(dur: number, mag: number) {
    this.cameraShakeTime = dur;
    this.cameraShakeMagnitude = mag;
  }

  public draw() {
    const ctx = this.getContext();
    
    // Background based on boss/overdrive
    let bgColor = "#0f172a";
    if (this.bossActive) bgColor = "#2e0f15";
    else if (this.player.overdriveTimer > 0) bgColor = "#1e1e0a";
    
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    
    ctx.save();
    if (this.cameraShakeTime > 0) {
      const dx = (Math.random() - 0.5) * this.cameraShakeMagnitude;
      const dy = (Math.random() - 0.5) * this.cameraShakeMagnitude;
      ctx.translate(dx, dy);
    }
    
    // Draw background wisps
    ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
    for (let i = 0; i < 20; i++) {
        const x = ((i * 47 + this.gameTimer * 20) % CANVAS_WIDTH);
        const y = ((i * 101 + this.gameTimer * 40) % CANVAS_HEIGHT);
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fill();
    }
    
    // Particles
    for (const p of this.particles) {
       ctx.globalAlpha = p.alpha;
       ctx.fillStyle = p.color;
       ctx.beginPath();
       ctx.arc(p.position.x, p.position.y, p.radius, 0, Math.PI*2);
       ctx.fill();
    }
    ctx.globalAlpha = 1.0;
    
    // Items
    for (const item of this.items) {
       ctx.fillStyle = item.color;
       ctx.beginPath();
       // Diamond shape for gems
       ctx.moveTo(item.position.x, item.position.y - item.radius);
       ctx.lineTo(item.position.x + item.radius, item.position.y);
       ctx.lineTo(item.position.x, item.position.y + item.radius);
       ctx.lineTo(item.position.x - item.radius, item.position.y);
       ctx.fill();
       
       ctx.strokeStyle = "#fff";
       ctx.lineWidth = 1;
       ctx.stroke();
    }

    // Projectiles
    for (const p of this.projectiles) {
       ctx.fillStyle = p.color;
       ctx.beginPath();
       ctx.arc(p.position.x, p.position.y, p.radius, 0, Math.PI*2);
       ctx.fill();
       // glow
       ctx.shadowColor = p.color;
       ctx.shadowBlur = 10;
       ctx.fill();
       ctx.shadowBlur = 0;
    }

    // Enemies
    for (const e of this.enemies) {
       ctx.fillStyle = e.color;
       ctx.beginPath();
       // Skulls: simple circle with eyes
       ctx.arc(e.position.x, e.position.y, e.radius, 0, Math.PI*2);
       ctx.fill();
       
       if (e.type === EnemyType.SHADOW_SKULL) {
          ctx.fillStyle = "#000";
          ctx.beginPath(); ctx.arc(e.position.x - 3, e.position.y - 2, 2, 0, Math.PI*2); ctx.fill();
          ctx.beginPath(); ctx.arc(e.position.x + 3, e.position.y - 2, 2, 0, Math.PI*2); ctx.fill();
       } else if (e.type === EnemyType.VOID_SENTINEL) {
          ctx.strokeStyle = "#ff0055";
          ctx.lineWidth = 3;
          ctx.stroke();
       }
       
       // HP Bar
       ctx.fillStyle = "red";
       ctx.fillRect(e.position.x - e.radius, e.position.y + e.radius + 2, e.radius * 2, 3);
       ctx.fillStyle = "green";
       ctx.fillRect(e.position.x - e.radius, e.position.y + e.radius + 2, (e.health/e.maxHealth) * e.radius * 2, 3);
    }
    
    // Player
    ctx.save();
    ctx.translate(this.player.position.x, this.player.position.y);
    
    // Overdrive aura
    if (this.player.overdriveTimer > 0) {
        ctx.beginPath();
        ctx.arc(0, 0, this.player.radius * 2.5 + Math.sin(this.gameTimer * 10)*5, 0, Math.PI*2);
        ctx.fillStyle = "rgba(255, 215, 0, 0.2)";
        ctx.fill();
    }
    
    // Draw Orbiters
    for (let i = 0; i < this.player.orbiters; i++) {
        const offsetAngle = this.gameTimer * 3 + (i * Math.PI * 2 / this.player.orbiters);
        const ox = Math.cos(offsetAngle) * 30;
        const oy = Math.sin(offsetAngle) * 30;
        ctx.fillStyle = "#ff00ff";
        ctx.beginPath();
        ctx.arc(ox, oy, 4, 0, Math.PI*2);
        ctx.fill();
    }

    // Player geometric chevron
    ctx.rotate(0); // If we wanted rotation based on mouse or movement
    ctx.fillStyle = "#fff";
    if (this.player.overdriveTimer > 0) ctx.fillStyle = "#ffd700";
    ctx.shadowColor = "#3b82f6";
    ctx.shadowBlur = 10;
    
    ctx.beginPath();
    ctx.moveTo(0, -this.player.radius);
    ctx.lineTo(this.player.radius, this.player.radius);
    ctx.lineTo(0, this.player.radius * 0.5);
    ctx.lineTo(-this.player.radius, this.player.radius);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.restore();
    
    ctx.restore();
  }
}
