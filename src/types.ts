export enum GameState {
  START = "START",
  PLAYING = "PLAYING",
  LEVEL_UP = "LEVEL_UP",
  GAME_OVER = "GAME_OVER",
}

export interface Vector2 {
  x: number;
  y: number;
}

export interface Player {
  position: Vector2;
  radius: number;
  speed: number;
  mana: number; // 0 to 100
  maxMana: number;
  spells: SpellType[];
  cooldowns: Record<SpellType | string, number>;
  orbiters: number;
  overdriveTimer: number;
}

export enum SpellType {
  MAGIC_MISSILE = "MAGIC_MISSILE",
  FIREBALL = "FIREBALL",
  ICE_SHARD = "ICE_SHARD",
  LIGHTNING = "LIGHTNING",
}

export interface Projectile {
  id: string;
  position: Vector2;
  velocity: Vector2;
  radius: number;
  damage: number;
  type: SpellType;
  color: string;
  isEnemy: boolean;
  markedForDeletion: boolean;
  chainCount?: number;
}

export enum EnemyType {
  SHADOW_SKULL = "SHADOW_SKULL",
  CORRUPTED_CRYSTAL = "CORRUPTED_CRYSTAL",
  VOID_SENTINEL = "VOID_SENTINEL", // Boss
}

export interface Enemy {
  id: string;
  type: EnemyType;
  position: Vector2;
  velocity: Vector2;
  radius: number;
  health: number;
  maxHealth: number;
  color: string;
  markedForDeletion: boolean;
  spawnTime: number; // Used for sine wave calculation
  stateTimer: number; // Used for crystal dash
}

export enum ItemType {
  MANA_GEM = "MANA_GEM",
  ARCANE_OVERDRIVE = "ARCANE_OVERDRIVE",
  PRISMATIC_GEM = "PRISMATIC_GEM",
}

export interface Item {
  id: string;
  type: ItemType;
  position: Vector2;
  radius: number;
  color: string;
  markedForDeletion: boolean;
  magnetize: boolean;
}

export interface Particle {
  position: Vector2;
  velocity: Vector2;
  radius: number;
  color: string;
  alpha: number;
  decay: number;
  markedForDeletion: boolean;
}
