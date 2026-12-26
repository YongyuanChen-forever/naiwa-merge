import {
  BoxCollider2D, CircleCollider2D, Collider2D, Contact2DType, ERigidBody2DType,
  isValid, Node, PhysicsSystem2D, RigidBody2D, Vec2,
} from 'cc';
import { seededRandom } from '../../core/Random';
import { addScore } from '../../core/Score';
import {
  ARENA, clampFruitX, COMBO_WINDOW, DANGER_SECONDS, DEFAULT_DIFFICULTY, DROP_COOLDOWN, FRUITS, fruitSpec, MAX_RANK,
  nextRankAfterMerge, PHYSICS, RoundDropPool,
} from './FruitRules';
import type { DifficultyPreset, FruitRank } from './FruitRules';
import type { RoundCheckpoint } from '../persistence/RoundCheckpoint';


export interface MergeNotice {
  readonly x: number;
  readonly y: number;
  readonly rank: FruitRank;
  readonly resultRank: FruitRank | null;
  readonly points: string;
  readonly combo: number;
  readonly ordinal: number;
}

export interface PhysicsHooks {
  mountFruit(node: Node, rank: FruitRank, fused?: boolean): void;
  onMerge(notice: MergeNotice): void;
  onDrop?(node: Node): void;
  onImpact?(speed: number, first?: Node, second?: Node): void;
  onEnd?(): void;
}

export interface PhysicsSnapshot {
  readonly waitingRank: FruitRank | null;
  readonly nextRank: FruitRank;
  readonly waitingX: number;
  readonly cooldown: number;
  readonly score: string;
  readonly combo: number;
  readonly ended: boolean;
  readonly dangerProgress: number;
  readonly drops: number;
  readonly bodyCount: number;
  readonly boundsRepairs: number;
}

export interface RoundDiagnostics {
  readonly difficulty: DifficultyPreset;
  readonly drops: number;
  readonly elapsedSeconds: number;
  readonly bodyCount: number;
  readonly rankCounts: readonly number[];
  readonly highestMergedRank: FruitRank | null;
  readonly mergeCount: number;
  readonly chainMerges: number;
  readonly mergesPerTenDrops: number;
  readonly stackHeightRatio: number;
  readonly endReason: 'danger-line' | null;
  readonly dropPoolTickets: readonly number[];
}

export interface PhysicsTiming {
  lastFrameMs: number;
  lastSubsteps: number;
  lastDiscardedMs: number;
  discardedMs: number;
  longFrames: number;
  maxFrameMs: number;
  frames: number;
  simulatedSteps: number;
}

interface BodyFruit {
  readonly id: number;
  readonly rank: FruitRank;
  readonly node: Node;
  readonly body: RigidBody2D;
  readonly collider: CircleCollider2D;
  readonly contacts: Map<BodyFruit, boolean>;
  endedContacts: boolean;
  entered: boolean;
  dangerTime: number;
  comboDepth: number;
  mergedAt: number;
}

interface Pair {
  readonly first: number;
  readonly second: number;
}

interface XY { readonly x: number; readonly y: number }

interface SweepBody {
  GetLinearVelocity(): XY;
  IsBullet(): boolean;
  SetBullet(on: boolean): void;
}

const POSITION_MARGIN = 0.75;
const OUTSIDE_TOLERANCE = 3;
const MIN_IMPACT_SPEED = 1.6;
const MIN_IMPACT_INTERVAL = 0.095;
const MAX_STACK_VERTICAL_SPEED = 1.4; // Box2D world units per second.
const MAX_FRAME_SECONDS = PHYSICS.fixedStep * PHYSICS.maxSubSteps;
const LONG_FRAME_MS = 50;
const SHAKE_SECONDS = 0.72;
const SHAKE_PULSE_INTERVAL = 0.18;
const SHAKE_PULSES = [
  { x: 3.5, y: 5.35 }, { x: -4.1, y: 3.45 }, { x: 3.25, y: 2.35 }, { x: -2.1, y: 1.35 },
] as const; // Box2D world units per second of desired velocity change before mass adjustment.
const SHAKE_MAX_HORIZONTAL_SPEED = 5.3;
const SHAKE_MAX_UPWARD_SPEED = 5.8;
const REVIVE_HEADROOM_MARGIN = 8;

function midpoint(a: XY, b: XY): XY {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

export class FruitPhysics {

  engineMs = 0;
  mergeMs = 0;
  impactMs = 0;
  stacked = 0;
  private readonly system: PhysicsSystem2D;
  private readonly restoreSystem: () => void;
  private readonly fruits = new Map<number, BodyFruit>();
  private readonly byCollider = new Map<Collider2D, BodyFruit>();
  private readonly requests = new Map<string, Pair>();
  private readonly overflowing = new Set<Node>();
  private readonly walls: Node[] = [];
  private readonly frameTiming: PhysicsTiming = {
    lastFrameMs: 0, lastSubsteps: 0, lastDiscardedMs: 0, discardedMs: 0,
    longFrames: 0, maxFrameMs: 0, frames: 0, simulatedSteps: 0,
  };
  private difficulty: DifficultyPreset = DEFAULT_DIFFICULTY;
  private dropPool = new RoundDropPool(DEFAULT_DIFFICULTY);
  private nextId = 1;
  private randomState: number;
  private waiting: FruitRank | null = null;
  private waitingSerial = 0;
  private waitingAtEnd: FruitRank | null = null;
  private queued: FruitRank = 1;
  private x = 0;
  private cooldown = 0;
  private score = '0';
  private combo = 0;
  private now = 0;
  private lastComboAt = -Infinity;
  private lastSoundAt = -Infinity;
  private remainder = 0;
  private skipResumeFrame = false;
  private gravityScale = -1;
  private impact = 0;
  private impactFirst = 0;
  private impactSecond = 0;
  private dangerProgress = 0;
  private drops = 0;
  private highestMergedRank: FruitRank | null = null;
  private mergeCount = 0;
  private chainMerges = 0;
  private boundsRepairs = 0;
  private ended = false;
  private suspended = false;
  private disposed = false;
  private processingPhysics = false;
  private shakeRemaining = 0;
  private nextShakePulse = 0;
  private bodyInjected = false;

  constructor(private readonly arena: Node, private readonly hooks: PhysicsHooks, seed = 0) {
    if (!PhysicsSystem2D.PHYSICS_BOX2D && !PhysicsSystem2D.PHYSICS_BOX2D_WASM) {
      throw new Error('Fruit Physics V2 requires the Cocos Box2D 2D backend.');
    }
    this.randomState = seed >>> 0;
    this.system = PhysicsSystem2D.instance;
    const physics = this.system;
    const prior = {
      enable: physics.enable, auto: physics.autoSimulation, gravity: physics.gravity.clone(),
      step: physics.fixedTimeStep, substeps: physics.maxSubSteps,
      velocity: physics.velocityIterations, position: physics.positionIterations,
    };
    this.restoreSystem = () => {
      physics.resetAccumulator();
      physics.enable = prior.enable;
      physics.autoSimulation = prior.auto;
      physics.gravity = prior.gravity;
      physics.fixedTimeStep = prior.step;
      physics.maxSubSteps = prior.substeps;
      physics.velocityIterations = prior.velocity;
      physics.positionIterations = prior.position;
    };
    physics.autoSimulation = false;
    physics.fixedTimeStep = PHYSICS.fixedStep;
    physics.maxSubSteps = PHYSICS.maxSubSteps;
    physics.velocityIterations = PHYSICS.velocityIterations;
    physics.positionIterations = PHYSICS.positionIterations;
    this.updateGravity();
    this.makeContainer();
    this.reset(seed);

  }

  get timing(): Readonly<PhysicsTiming> { return this.frameTiming; }
  get shaking(): boolean { return this.shakeRemaining > 0; }
  get waitingGeneration(): number { return this.waitingSerial; }
  get injectedRound(): boolean { return this.bodyInjected; }
  get consumedMergeCount(): number { return this.mergeCount; }

  get dangerousBodies(): ReadonlySet<Node> { return this.overflowing; }

  get maxDropRadius(): number {
    const tickets = this.dropPool.tickets;
    for (let index = FRUITS.length - 1; index >= 0; index--) {
      if (tickets[index] > 0) return FRUITS[index].radius;
    }
    return FRUITS[0].radius;
  }

  get snapshot(): PhysicsSnapshot {
    return {
      waitingRank: this.waiting, nextRank: this.queued, waitingX: this.x, cooldown: this.cooldown,
      score: this.score, combo: this.combo, ended: this.ended, dangerProgress: this.dangerProgress,
      drops: this.drops, bodyCount: this.fruits.size, boundsRepairs: this.boundsRepairs,
    };
  }

  get diagnostics(): RoundDiagnostics {
    const rankCounts = new Array<number>(MAX_RANK).fill(0);
    let bodyCount = 0;
    let stackTop: number = ARENA.floor;
    for (const fruit of this.fruits.values()) {
      if (!fruit.entered) continue;
      rankCounts[fruit.rank - 1]++;
      bodyCount++;
      if (Math.abs(fruit.body.linearVelocity.y) <= MAX_STACK_VERTICAL_SPEED) {
        stackTop = Math.max(stackTop, fruit.node.position.y + fruitSpec(fruit.rank).radius);
      }
    }
    return {
      difficulty: this.difficulty,
      drops: this.drops,
      elapsedSeconds: this.now,
      bodyCount,
      rankCounts,
      highestMergedRank: this.highestMergedRank,
      mergeCount: this.mergeCount,
      chainMerges: this.chainMerges,
      mergesPerTenDrops: this.drops ? (this.mergeCount * 10) / this.drops : 0,
      stackHeightRatio: (stackTop - ARENA.floor) / (ARENA.wallTop - ARENA.floor),
      endReason: this.ended ? 'danger-line' : null,
      dropPoolTickets: this.dropPool.tickets,
    };
  }

  /** Records settled game data at a frame boundary, outside a locked Box2D callback. */
  captureRound(): RoundCheckpoint | null {
    if (this.disposed || this.processingPhysics || this.system.stepping || this.requests.size) return null;
    const unlocked: FruitRank[] = [];
    for (let rank = 4; rank <= MAX_RANK; rank++) {
      if (this.dropPool.tickets[rank - 1] > 0) unlocked.push(rank as FruitRank);
    }
    const bodies = Array.from(this.fruits.values(), fruit => {
      const velocity = fruit.body.linearVelocity;
      return {
        id: fruit.id, rank: fruit.rank,
        x: fruit.node.position.x, y: fruit.node.position.y, angle: fruit.node.angle % 360,
        velocityX: velocity.x, velocityY: velocity.y, angularVelocity: fruit.body.angularVelocity,
        entered: fruit.entered, dangerTime: fruit.dangerTime, comboDepth: fruit.comboDepth,
        mergedAt: Number.isFinite(fruit.mergedAt) ? fruit.mergedAt : null,
      };
    });
    return {
      bodies, randomState: this.randomState, nextId: this.nextId, waiting: this.waiting,
      queued: this.queued, waitingX: this.x, cooldown: this.cooldown, score: this.score,
      combo: this.combo, elapsed: this.now, lastComboAt: Number.isFinite(this.lastComboAt) ? this.lastComboAt : null,
      drops: this.drops, highestMergedRank: this.highestMergedRank, mergeCount: this.mergeCount,
      chainMerges: this.chainMerges, boundsRepairs: this.boundsRepairs, unlocked, ended: this.ended,
      ...(this.waitingAtEnd === null ? {} : { reviveWaiting: this.waitingAtEnd }),
    };
  }

  /** Rebuilds the session's bodies. Box2D reconstructs its internal contact cache on the next step. */
  restoreRound(saved: RoundCheckpoint): void {
    if (this.disposed || this.system.stepping) throw new Error('Cannot restore a round during a physics step');
    this.reset(saved.randomState, DEFAULT_DIFFICULTY);
    let longestOverflow = 0;
    for (const body of saved.bodies) {
      this.nextId = body.id;
      const id = this.spawnBody(body.rank, body.x, body.y, { x: body.velocityX, y: body.velocityY }, body.entered);
      const fruit = this.fruits.get(id)!;
      fruit.node.setPosition(body.x, body.y, 0);
      fruit.node.angle = body.angle;
      fruit.body.angularVelocity = body.angularVelocity;
      if (this.overDangerLine(fruit)) {
        fruit.dangerTime = body.dangerTime;
        this.overflowing.add(fruit.node);
        longestOverflow = Math.max(longestOverflow, body.dangerTime);
      }
      fruit.comboDepth = body.comboDepth;
      fruit.mergedAt = body.mergedAt ?? -Infinity;
    }
    this.nextId = saved.nextId;
    this.randomState = saved.randomState;
    this.replaceWaiting(saved.waiting);
    this.waitingAtEnd = saved.ended ? saved.reviveWaiting ?? null : null;
    this.queued = saved.queued;
    this.x = saved.waitingX;
    this.cooldown = saved.cooldown;
    this.score = saved.score;
    this.combo = saved.combo;
    this.now = saved.elapsed;
    this.lastComboAt = saved.lastComboAt ?? -Infinity;
    this.drops = saved.drops;
    this.highestMergedRank = saved.highestMergedRank;
    this.mergeCount = saved.mergeCount;
    this.chainMerges = saved.chainMerges;
    this.boundsRepairs = saved.boundsRepairs;
    for (const rank of saved.unlocked) this.dropPool.unlock(rank);
    this.dangerProgress = Math.min(1, longestOverflow / DANGER_SECONDS);
    this.ended = saved.ended;
    this.system.enable = !this.ended && !this.suspended;
  }

  aim(x: number): void {
    if (!this.waiting || this.ended || this.suspended || this.disposed || this.shaking || !Number.isFinite(x)) return;
    this.x = clampFruitX(x, fruitSpec(this.waiting).radius, POSITION_MARGIN);
  }

  /** Finds the closest actual circle containing an arena-local point while hammer selection freezes the board. */
  pickTarget(x: number, y: number): number | null {
    if (!this.suspended || this.ended || this.disposed || this.shaking || this.processingPhysics || this.system.stepping
        || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    let target: number | null = null;
    let nearest = Infinity;
    for (const fruit of this.fruits.values()) {
      if (!this.isTargetable(fruit)) continue;
      const { position, angle } = fruit.node;
      const offset = fruit.collider.offset;
      const rotation = angle * Math.PI / 180;
      const cos = Math.cos(rotation), sin = Math.sin(rotation);
      // The rigid body is a unit-scale child of the arena. The animated artwork is below it.
      const dx = x - (position.x + offset.x * cos - offset.y * sin);
      const dy = y - (position.y + offset.x * sin + offset.y * cos);
      const distance = dx * dx + dy * dy;
      if (distance > fruit.collider.radius ** 2 || distance > nearest) continue;
      if (distance === nearest && target !== null && fruit.id > target) continue;
      target = fruit.id;
      nearest = distance;
    }
    return target;
  }

  removeTarget(id: number): 'removed' | 'invalid-target' | 'busy' | 'unavailable' {
    if (!this.suspended || this.ended || this.disposed || this.shaking) return 'unavailable';
    if (this.processingPhysics || this.system.stepping || this.requests.size) return 'busy';
    const fruit = this.fruits.get(id);
    if (!fruit || !this.isTargetable(fruit)) return 'invalid-target';
    this.removeFruit(fruit);
    // Survivor timers and the aggregate danger state are evaluated on the next live physics batch.
    return 'removed';
  }

  swapWaiting(): 'swapped' | 'same-rank' | 'unavailable' {
    if (this.waiting === null || this.cooldown > 0 || this.ended || this.suspended || this.disposed || this.shaking
        || this.processingPhysics || this.system.stepping || this.requests.size) return 'unavailable';
    if (this.waiting === this.queued) return 'same-rank';
    const waiting = this.waiting;
    this.replaceWaiting(this.queued);
    this.queued = waiting;
    this.aim(this.x);
    return 'swapped';
  }

  canStartShake(): boolean {
    if (this.ended || this.suspended || this.disposed || this.shaking || this.processingPhysics
        || this.system.stepping || this.requests.size) return false;
    for (const fruit of this.fruits.values()) {
      if (this.isTargetable(fruit)) return true;
    }
    return false;
  }

  startShake(): boolean {
    if (!this.canStartShake()) return false;
    this.nextShakePulse = 0;
    if (!this.applyShakePulse()) return false;
    this.shakeRemaining = SHAKE_SECONDS;
    return true;
  }

  canRevive(): boolean {
    if (!this.ended || this.disposed || this.processingPhysics || this.system.stepping || this.requests.size) return false;
    const limit = this.reviveTopLimit();
    for (const fruit of this.fruits.values()) {
      if (this.isTargetable(fruit) && this.circleTop(fruit) > limit) return true;
    }
    return false;
  }

  reviveUpper(): boolean {
    if (!this.canRevive()) return false;
    const limit = this.reviveTopLimit();
    for (const fruit of this.fruits.values()) {
      if (this.circleTop(fruit) > limit) this.removeFruit(fruit);
      else fruit.dangerTime = 0;
    }
    // Every remaining circle now fits under the revive boundary, which is below the danger line.
    this.overflowing.clear();
    this.dangerProgress = 0;
    this.impact = 0;
    this.replaceWaiting(this.waitingAtEnd);
    this.waitingAtEnd = null;
    if (this.waiting !== null) this.x = clampFruitX(this.x, fruitSpec(this.waiting).radius, POSITION_MARGIN);
    this.ended = false;
    this.resetClock();
    this.skipResumeFrame = true;
    this.system.enable = !this.suspended;
    return true;
  }

  drop(): boolean {
    if (!this.waiting || this.ended || this.suspended || this.disposed || this.shaking) return false;
    const position = this.boundedCenter(this.x, ARENA.waitingY, fruitSpec(this.waiting).radius);
    const id = this.spawnBody(this.waiting, position.x, position.y);
    const dropped = this.fruits.get(id);
    if (dropped) this.hooks.onDrop?.(dropped.node);
    this.replaceWaiting(null);
    this.cooldown = DROP_COOLDOWN;
    this.drops++;
    return true;
  }

  // D3 experiment, outside Box2D's world lock. Both circles must be slow and in a stack to
  // skip a dynamic pair sweep. Walls are still swept by Box2D. No transform or velocity edits.
  private selectSweeps(): void {
    if (!PhysicsSystem2D.PHYSICS_BOX2D) return;
    const limit = MAX_STACK_VERTICAL_SPEED * Math.abs(this.arena.worldScale.x);
    for (const f of this.fruits.values()) {
      const b = f.body.impl?.impl as SweepBody | undefined;
      if (!b || typeof b.IsBullet !== 'function' || typeof b.SetBullet !== 'function'
          || typeof b.GetLinearVelocity !== 'function') continue;
      const v = b.GetLinearVelocity();
      const stacked = !this.shaking && f.entered && f.contacts.size > 0
        && this.circleTop(f) < ARENA.dangerY && v.x * v.x + v.y * v.y <= limit * limit;
      if (stacked) this.stacked++;
      // The Cocos component's bullet field alone only affects the creation-time bodyDef.
      if (b.IsBullet() === stacked) {
        b.SetBullet(!stacked);
        f.body.bullet = !stacked;
      }
    }
  }

  update(delta: number): void {
    if (this.processingPhysics) return;

    this.engineMs = this.mergeMs = this.impactMs = this.stacked = 0;
    const timing = this.frameTiming;
    timing.lastSubsteps = 0;
    timing.lastDiscardedMs = 0;
    if (this.suspended || this.ended || this.disposed) return;
    this.updateGravity();
    const received = Number.isFinite(delta) ? Math.max(0, delta) : 0;
    const admitted = this.skipResumeFrame ? 0 : Math.min(MAX_FRAME_SECONDS, received);
    this.skipResumeFrame = false;
    timing.lastFrameMs = received * 1000;
    timing.lastDiscardedMs = (received - admitted) * 1000;
    timing.discardedMs += timing.lastDiscardedMs;
    timing.frames++;
    timing.maxFrameMs = Math.max(timing.lastFrameMs, timing.maxFrameMs);
    if (timing.lastFrameMs > LONG_FRAME_MS) timing.longFrames++;

    // Cocos Creator 3.8.8 retains the remainder and steps while it is strictly larger than the fixed step.
    // Mirror the same floating-point operations so playtime tracks the engine's actual consumed steps.
    this.remainder += admitted;
    while (timing.lastSubsteps < PHYSICS.maxSubSteps && this.remainder > PHYSICS.fixedStep) {
      this.remainder -= PHYSICS.fixedStep;
      timing.lastSubsteps++;
    }
    timing.simulatedSteps += timing.lastSubsteps;
    const simulated = timing.lastSubsteps * PHYSICS.fixedStep;
    this.now += simulated;
    if (!this.waiting && simulated > 0) {
      this.cooldown = Math.max(0, this.cooldown - simulated);
      if (this.cooldown < 1e-9) {
        this.cooldown = 0;
        const waiting = this.queued;
        this.replaceWaiting(waiting);
        this.queued = this.drawRank();
        this.x = clampFruitX(this.x, fruitSpec(waiting).radius, POSITION_MARGIN);
      }
    }
    if (this.now - this.lastComboAt > COMBO_WINDOW) this.combo = 0;

    // Reuse the engine's scene synchronization and deferred contacts with bounded input. The Director's
    // own postUpdate sees autoSimulation disabled, so it cannot also consume the original large frame.
    const shakeTime = Math.min(simulated, this.shakeRemaining);
    this.processingPhysics = true;
    try {
      if (shakeTime > 0 && this.nextShakePulse < SHAKE_PULSES.length
          && SHAKE_SECONDS - this.shakeRemaining + shakeTime + 1e-9 >= SHAKE_PULSE_INTERVAL * this.nextShakePulse) {
        this.applyShakePulse();
      }
      if (timing.lastSubsteps > 0) this.selectSweeps();
      const start = Date.now();
      this.system.autoSimulation = true;
      try {
        this.system.postUpdate(admitted);
      } finally {
        this.system.autoSimulation = false;
        this.engineMs = Date.now() - start;
      }
      if (timing.lastSubsteps > 0) this.afterPhysics(simulated - shakeTime);
    } finally {
      this.shakeRemaining -= shakeTime;
      this.processingPhysics = false;
    }
  }

  setSuspended(suspended: boolean): void {
    if (this.disposed || this.suspended === suspended) return;
    this.suspended = suspended;
    this.resetClock();
    this.skipResumeFrame = !suspended;
    // An exceptional suspension at the physics callback boundary must not drop a queued real contact.
    // Keep the queue for the next live batch; tools cannot alter an unsettled board.
    this.impact = 0;
    this.system.enable = !suspended && !this.ended;
  }

  private resetClock(): void {
    this.remainder = 0;
    this.system.resetAccumulator();
    this.frameTiming.lastSubsteps = 0;
    this.frameTiming.lastDiscardedMs = 0;
  }

  reset(seed = this.randomState, difficulty = this.difficulty): void {
    if (this.disposed) return;
    if (difficulty !== this.difficulty) {
      this.dropPool = new RoundDropPool(difficulty);
      this.difficulty = difficulty;
    }
    this.clearFruit();
    this.randomState = seed >>> 0;
    this.dropPool.reset();
    this.replaceWaiting(this.drawRank());
    this.waitingAtEnd = null;
    this.queued = this.drawRank();
    this.cooldown = 0;
    this.score = '0';
    this.combo = 0;
    this.x = 0;
    this.now = 0;
    this.resetClock();
    this.lastComboAt = -Infinity;
    this.lastSoundAt = -Infinity;
    this.dangerProgress = 0;
    this.drops = 0;
    this.highestMergedRank = null;
    this.mergeCount = 0;
    this.chainMerges = 0;
    this.boundsRepairs = 0;
    this.ended = false;
    this.shakeRemaining = 0;
    this.nextShakePulse = 0;
    this.bodyInjected = false;
    this.system.enable = !this.suspended;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    this.clearFruit();
    for (const wall of this.walls) {
      if (!wall.isValid) continue;
      wall.active = false;
      wall.destroy();
    }
    this.walls.length = 0;
    this.restoreSystem();
  }

  /** Creates a test fixture, disqualifying this round from awards based on normal play. */
  spawnFruit(rank: FruitRank, x: number, y: number, velocity?: XY, entered = false, fused = false): number {
    const id = this.spawnBody(rank, x, y, velocity, entered, fused);
    this.bodyInjected = true;
    return id;
  }

  /** Creates one game fruit. Velocity is expressed in Box2D's world units. */
  private spawnBody(rank: FruitRank, x: number, y: number, velocity?: XY, entered = false, fused = false): number {
    if (this.disposed || this.ended || this.system.stepping) {
      throw new Error('Cannot create a fruit in the current physics state.');
    }
    if (!Number.isFinite(x) || !Number.isFinite(y)
        || (velocity && (!Number.isFinite(velocity.x) || !Number.isFinite(velocity.y)))) {
      throw new RangeError('Invalid fruit position or velocity.');
    }
    const id = this.nextId++;
    const radius = fruitSpec(rank).radius;
    const position = this.boundedCenter(x, y, radius);
    const node = new Node('Fruit-' + id + '-L' + rank);
    node.layer = this.arena.layer;
    node.active = false;
    node.setParent(this.arena);
    node.setPosition(position.x, position.y, 0);

    const body = node.addComponent(RigidBody2D);
    body.type = ERigidBody2DType.Dynamic;
    body.enabledContactListener = true;
    body.bullet = true;
    body.linearDamping = PHYSICS.fruit.linearDamping;
    body.angularDamping = PHYSICS.fruit.angularDamping;
    const collider = node.addComponent(CircleCollider2D);
    collider.radius = radius;
    collider.friction = PHYSICS.fruit.friction;
    collider.restitution = PHYSICS.fruit.restitution;
    collider.density = PHYSICS.fruit.density;

    this.hooks.mountFruit(node, rank, fused);
    const fruit: BodyFruit = {
      id, rank, node, body, collider, contacts: new Map(), endedContacts: false, entered, dangerTime: 0, comboDepth: 0, mergedAt: -Infinity,
    };
    this.fruits.set(id, fruit);
    this.byCollider.set(collider, fruit);
    collider.on(Contact2DType.BEGIN_CONTACT, this.contactStarted, this);
    collider.on(Contact2DType.END_CONTACT, this.contactEnded, this);
    node.active = true;
    if (velocity) body.linearVelocity = new Vec2(velocity.x, velocity.y);
    return id;
  }

  private makeContainer(): void {
    const t = ARENA.wallThickness;
    const height = ARENA.wallTop - ARENA.floor + t;
    const middle = (ARENA.wallTop + ARENA.floor - t) / 2;
    this.wall('ContainerFloor', 0, ARENA.floor - t / 2, ARENA.right - ARENA.left + 2 * t, t);
    this.wall('ContainerLeftWall', ARENA.left - t / 2, middle, t, height);
    this.wall('ContainerRightWall', ARENA.right + t / 2, middle, t, height);
  }

  private wall(name: string, x: number, y: number, width: number, height: number): void {
    const node = new Node(name);
    node.layer = this.arena.layer;
    node.active = false;
    node.setParent(this.arena);
    node.setPosition(x, y, 0);
    const body = node.addComponent(RigidBody2D);
    body.type = ERigidBody2DType.Static;
    const collider = node.addComponent(BoxCollider2D);
    collider.size.set(width, height);
    collider.friction = PHYSICS.wall.friction;
    collider.restitution = PHYSICS.wall.restitution;
    node.active = true;
    this.walls.push(node);
  }

  private updateGravity(): void {
    const scale = Math.abs(this.arena.worldScale.y);
    if (Math.abs(scale - this.gravityScale) < 0.0001) return;
    this.gravityScale = scale;
    this.system.gravity = new Vec2(0, PHYSICS.gravityY * scale);
  }

  private drawRank(): FruitRank {
    const draw = seededRandom(this.randomState, this.dropPool.drawRange);
    this.randomState = draw.state;
    return this.dropPool.rankForDraw(draw.value);
  }

  private replaceWaiting(rank: FruitRank | null): void {
    this.waiting = rank;
    this.waitingSerial++;
  }

  private applyShakePulse(): boolean {
    const pulse = SHAKE_PULSES[this.nextShakePulse++];
    const scale = Math.abs(this.arena.worldScale.x);
    const horizontalLimit = SHAKE_MAX_HORIZONTAL_SPEED * scale;
    const upwardLimit = SHAKE_MAX_UPWARD_SPEED * scale;
    let applied = false;
    for (const fruit of this.fruits.values()) {
      if (!this.isTargetable(fruit) || !fruit.body.enabledInHierarchy) continue;
      const mass = fruit.body.getMass();
      if (!Number.isFinite(mass) || mass <= 0) continue;
      const velocity = fruit.body.linearVelocity;
      const strength = (.84 + (fruit.id % 5) * .08) * scale;
      // Alternate neighbouring identifiers so a compact stack can loosen instead of swaying in unison.
      const direction = fruit.id % 2 === 0 ? -1 : 1;
      const minX = Math.min(0, -horizontalLimit - velocity.x);
      const maxX = Math.max(0, horizontalLimit - velocity.x);
      let dx = Math.max(minX, Math.min(maxX, pulse.x * direction * strength));
      const dy = Math.min(Math.max(0, upwardLimit - velocity.y), pulse.y * strength);
      // At the cap, a small opposing impulse can still move a fruit without accelerating it further.
      if (!dx && !dy) dx = -Math.sign(velocity.x) * Math.min(Math.abs(velocity.x), Math.abs(pulse.x) * strength);
      if (!dx && !dy) continue;
      fruit.body.applyLinearImpulseToCenter(new Vec2(dx * mass, dy * mass), true);
      applied = true;
    }
    return applied;
  }

  // Only capture primitive candidates while Box2D may be locked.
  private contactStarted(self: Collider2D, other: Collider2D): void {
    if (this.suspended || this.ended || this.disposed) return;
    const a = this.byCollider.get(self);
    const b = this.byCollider.get(other);
    if (!a) return;
    if (b) {
      // Both one-fixture circles receive the same BEGIN. An END marks it false, allowing recontact.
      if (a.contacts.get(b) === true) return;
      a.contacts.set(b, true);
      b.contacts.set(a, true);
    }
    const av = a.body.linearVelocity;
    const bv = b?.body.linearVelocity;
    const speed = Math.hypot(av.x - (bv?.x ?? 0), av.y - (bv?.y ?? 0));
    if (speed > this.impact) {
      this.impactFirst = a.id;
      this.impactSecond = b?.id ?? 0;
    }
    this.impact = Math.max(this.impact, speed);
    if (!b || a.rank !== b.rank) return;
    const first = Math.min(a.id, b.id);
    const second = Math.max(a.id, b.id);
    const key = first + ':' + second;
    this.requests.set(key, { first, second });
  }

  private contactEnded(self: Collider2D, other: Collider2D): void {
    const a = this.byCollider.get(self);
    const b = this.byCollider.get(other);
    if (!a || !b || a.contacts.get(b) !== true) return;
    a.endedContacts = b.endedContacts = true;
    // Retain contact made and lost within this batch until entry has been evaluated after sync.
    a.contacts.set(b, false);
    b.contacts.set(a, false);
  }

  private afterPhysics(delta: number): void {
    if (this.suspended || this.ended || this.disposed) return;
    this.markEntries();
    const started = this.requests.size ? Date.now() : 0;
    const merged = this.resolveMerges();
    if (started) this.mergeMs = Date.now() - started;
    if (!merged && this.impact >= MIN_IMPACT_SPEED && this.now - this.lastSoundAt >= MIN_IMPACT_INTERVAL) {
      this.lastSoundAt = this.now;
      const impactStart = Date.now();
      this.hooks.onImpact?.(this.impact, this.fruits.get(this.impactFirst)?.node, this.fruits.get(this.impactSecond)?.node);
      this.impactMs = Date.now() - impactStart;
    }
    this.impact = 0;
    this.inspectDanger(delta);
  }

  private markEntries(): void {
    for (const fruit of this.fruits.values()) {
      if (fruit.entered) continue;
      const radius = fruit.collider.radius;
      const centerY = fruit.node.position.y + fruit.collider.offset.y;
      if (centerY + radius <= ARENA.dangerY || (fruit.contacts.size > 0 && centerY - radius <= ARENA.dangerY)) {
        fruit.entered = true;
      }
    }
    for (const fruit of this.fruits.values()) {
      if (fruit.entered && !fruit.endedContacts) continue;
      fruit.endedContacts = false;
      for (const [support, active] of fruit.contacts) {
        if (!fruit.entered && support.entered) {
          const dx = fruit.node.position.x - support.node.position.x;
          const dy = fruit.node.position.y - support.node.position.y;
          // A real Box2D contact with an entered, lower circle can support a drop whose bottom never reached the line.
          if (dy > Math.abs(dx) * .15) fruit.entered = true;
        }
        if (!active) fruit.contacts.delete(support);
      }
    }
  }

  private resolveMerges(): boolean {
    if (!this.requests.size) return false;
    const pairs = Array.from(this.requests.values()).sort((a, b) => a.first - b.first || a.second - b.second);
    this.requests.clear();
    const locked = new Set<number>();
    const merges: Array<readonly [BodyFruit, BodyFruit]> = [];
    for (const pair of pairs) {
      if (locked.has(pair.first) || locked.has(pair.second)) continue;
      const first = this.fruits.get(pair.first);
      const second = this.fruits.get(pair.second);
      if (!first || !second || first.rank !== second.rank) continue;
      locked.add(first.id);
      locked.add(second.id);
      merges.push([first, second]);
    }
    for (const [first, second] of merges) this.merge(first, second);
    return merges.length > 0;
  }

  private merge(first: BodyFruit, second: BodyFruit): void {
    const center = midpoint(first.node.position, second.node.position);
    const velocity = midpoint(first.body.linearVelocity, second.body.linearVelocity);
    const resultRank = nextRankAfterMerge(first.rank);
    const combo = 1 + Math.max(
      this.now - first.mergedAt <= COMBO_WINDOW ? first.comboDepth : 0,
      this.now - second.mergedAt <= COMBO_WINDOW ? second.comboDepth : 0,
    );
    const entered = first.entered || second.entered;
    const continuedFirst = this.overDangerLine(first) && this.overflowing.has(first.node);
    const continuedSecond = this.overDangerLine(second) && this.overflowing.has(second.node);
    const carriedDanger = Math.max(continuedFirst ? first.dangerTime : 0, continuedSecond ? second.dangerTime : 0);
    this.removeFruit(first);
    this.removeFruit(second);
    let result = center;
    if (resultRank !== null) {
      result = this.mergeCenter(center, fruitSpec(resultRank).radius);
      const id = this.spawnBody(resultRank, result.x, result.y, {
        x: Math.max(-3.5, Math.min(3.5, velocity.x * 0.55)),
        y: Math.max(-5.5, Math.min(2.2, velocity.y * 0.55)),
      }, entered, true);
      const fruit = this.fruits.get(id)!;
      if ((continuedFirst || continuedSecond) && this.overDangerLine(fruit)) {
        fruit.dangerTime = carriedDanger;
        this.overflowing.add(fruit.node);
      }
      fruit.comboDepth = combo;
      fruit.mergedAt = this.now;
      this.dropPool.unlock(resultRank);
      if (resultRank > (this.highestMergedRank ?? 0)) this.highestMergedRank = resultRank;
    }
    this.mergeCount++;
    if (combo > 1) this.chainMerges++;
    const points = fruitSpec(first.rank).mergePoints;
    this.score = addScore(this.score, points);
    this.combo = combo;
    this.lastComboAt = this.now;
    this.hooks.onMerge({ x: result.x, y: result.y, rank: first.rank, resultRank, points, combo, ordinal: this.mergeCount });
  }

  private boundedCenter(x: number, y: number, radius: number): XY {
    return { x: clampFruitX(x, radius, POSITION_MARGIN), y: Math.max(ARENA.floor + radius + POSITION_MARGIN, y) };
  }

  private mergeCenter(origin: XY, radius: number): XY {
    const bounded = this.boundedCenter(origin.x, origin.y, radius);
    let chosen = bounded;
    let best = this.placementCost(chosen, origin, radius);
    if (best < 1) return chosen;
    // Prefer the contact midpoint. Move only enough to resolve deep overlap with neighbors.
    const distance = Math.min(14, radius * 0.26);
    for (const [dx, dy] of [[0, 1], [-1, 0], [1, 0], [-1, 1], [1, 1], [0, 2]]) {
      const sample = this.boundedCenter(bounded.x + dx * distance, bounded.y + dy * distance, radius);
      const cost = this.placementCost(sample, origin, radius);
      if (cost < best) {
        best = cost;
        chosen = sample;
      }
    }
    return chosen;
  }

  private placementCost(candidate: XY, origin: XY, radius: number): number {
    let cost = Math.hypot(candidate.x - origin.x, candidate.y - origin.y);
    for (const other of this.fruits.values()) {
      const position = other.node.position;
      const otherRadius = fruitSpec(other.rank).radius;
      const depth = radius + otherRadius - Math.hypot(candidate.x - position.x, candidate.y - position.y);
      const excessive = Math.max(0, depth - Math.min(radius, otherRadius) * 0.24);
      cost += excessive * excessive * 0.28;
    }
    return cost;
  }

  private inspectDanger(delta: number): void {
    let longest = 0;
    for (const fruit of this.fruits.values()) {
      const radius = fruit.collider.radius;
      this.correctEscape(fruit, radius);
      if (this.overDangerLine(fruit)) {
        // The first displayed warning does not consume time before the crossing was observed.
        if (this.overflowing.has(fruit.node)) fruit.dangerTime += delta;
        else this.overflowing.add(fruit.node);
        longest = Math.max(longest, fruit.dangerTime);
      } else {
        fruit.dangerTime = 0;
        this.overflowing.delete(fruit.node);
      }
    }
    this.dangerProgress = Math.min(1, longest / DANGER_SECONDS);
    if (delta <= 0 || longest + 1e-9 < DANGER_SECONDS) return;
    this.ended = true;
    this.waitingAtEnd = this.waiting;
    this.replaceWaiting(null);
    this.system.enable = false;
    this.hooks.onEnd?.();
  }

  private overDangerLine(fruit: BodyFruit): boolean {
    return fruit.entered && this.circleTop(fruit) > ARENA.dangerY;
  }

  private circleTop(fruit: BodyFruit): number {
    const { x, y } = fruit.collider.offset;
    const top = fruit.node.position.y + fruit.collider.radius;
    if (!x && !y) return top;
    const angle = fruit.node.angle * Math.PI / 180;
    return top + x * Math.sin(angle) + y * Math.cos(angle);
  }

  private reviveTopLimit(): number {
    const height = ARENA.dangerY - ARENA.floor;
    return ARENA.dangerY - Math.max(height / 3, this.maxDropRadius * 2 + REVIVE_HEADROOM_MARGIN);
  }

  private correctEscape(fruit: BodyFruit, radius: number): void {
    const p = fruit.node.position;
    const outside = p.x - radius < ARENA.left - OUTSIDE_TOLERANCE || p.x + radius > ARENA.right + OUTSIDE_TOLERANCE;
    const below = p.y - radius < ARENA.floor - OUTSIDE_TOLERANCE;
    if (!outside && !below) return;
    this.boundsRepairs++;
    const fixed = this.boundedCenter(p.x, p.y, radius);
    const v = fruit.body.linearVelocity;
    fruit.node.setPosition(fixed.x, fixed.y, p.z);
    fruit.body.linearVelocity = new Vec2(outside ? 0 : v.x, below ? Math.max(0, v.y) : v.y);
  }

  private isTargetable(fruit: BodyFruit): boolean {
    return isValid(fruit.node, true) && fruit.node.activeInHierarchy && isValid(fruit.body, true)
      && isValid(fruit.collider, true) && fruit.collider.enabledInHierarchy;
  }

  private removeFruit(fruit: BodyFruit): void {
    this.fruits.delete(fruit.id);
    this.byCollider.delete(fruit.collider);
    this.overflowing.delete(fruit.node);
    for (const other of fruit.contacts.keys()) other.contacts.delete(fruit);
    fruit.contacts.clear();
    fruit.collider.off(Contact2DType.BEGIN_CONTACT, this.contactStarted, this);
    fruit.collider.off(Contact2DType.END_CONTACT, this.contactEnded, this);
    if (!fruit.node.isValid) return;
    fruit.node.active = false;
    fruit.node.destroy();
  }

  private clearFruit(): void {
    for (const fruit of this.fruits.values()) this.removeFruit(fruit);
    this.requests.clear();
    this.impact = 0;
  }
}
