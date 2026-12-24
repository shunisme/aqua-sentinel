/**
 * Simulated leak for the live preview. It follows the same rules as the ESP32
 * sketch in firmware/aqua_sentinel_node: sample every 200 ms, wait 2 s before
 * trusting a wet/dry change, then post the raw ADC value to Supabase.
 * Only the water is sped up. The live preview uses the same class to move the
 * model to a real board's readings, and nothing is simulated then.
 */
import { levelPctFromRaw, rawFromLevelPct } from '../../services/sensorFeed';

export type LeakSize = 'drip' | 'steady' | 'burst';

export const WET_DEBOUNCE_S = 2;
const SAMPLE_S = 0.2;
const LEVEL_CHANGE_PCT = 10;
const LEVEL_MIN_POST_GAP_S = 30;
/** Time for a post to travel to the dashboard in the animation. */
export const POST_TRAVEL_S = 1;
/** Level at which the comparator on the sensor board trips. */
export const PREVIEW_WET_AT = 30;
export const TRACE_SECONDS = 40;

const FLOW: Record<LeakSize, number> = { drip: 0.55, steady: 1.1, burst: 2.6 };
const FILL_START = 2.6; // tray volume when water first touches the sensor
const FILL_FULL = 9; // tray volume when the sensor is covered
export const TRAY_MAX = 11;

export interface PreviewPost {
  id: number;
  wet: boolean;
  raw: number;
  event: 'boot' | 'change' | 'level';
  sentAt: number;
}

/** What a real sensor reports. */
export interface LiveReading {
  wet: boolean;
  level: number;
}

export interface PreviewSnapshot {
  t: number;
  leaking: boolean;
  size: LeakSize;
  volume: number;
  level: number;
  raw: number;
  touching: boolean;
  /** Seconds left before a wet/dry change is trusted, or null. */
  settling: number | null;
  wet: boolean;
  lastPost: PreviewPost | null;
  /** What the dashboard shows, one trip behind the board. */
  dashboardWet: boolean;
  dashboardLevel: number;
  trace: Array<[number, number]>;
  live: boolean;
}

export class LeakSimulation {
  t = 0;
  leaking = false;
  size: LeakSize = 'steady';
  volume = 0;
  wiping = false;
  wet = false;
  posts: PreviewPost[] = [];
  dashboardWet = false;
  dashboardLevel = 0;
  live: LiveReading | null = null;
  /** What the tablet says under "Dry", and in place of it when there is no reading. */
  place = 'Under the kitchen sink';
  idleTitle = 'No board yet';

  private level = 0;
  private raw = rawFromLevelPct(0);
  private candidate = false;
  private candidateAt = 0;
  private nextSample = 0;
  private lastPostedLevel = 0;
  private lastLevelPostAt = 0;
  private trace: Array<[number, number]> = [];
  private delivered = 0;
  private nextId = 1;

  /** 'demo' runs the made-up leak, 'live' only ever shows a real board. */
  constructor(readonly mode: 'demo' | 'live' = 'demo') {
    this.post('boot');
  }

  start() {
    this.leaking = true;
    this.wiping = false;
  }

  closeValve() {
    this.leaking = false;
  }

  wipe() {
    this.leaking = false;
    this.wiping = true;
  }

  follow(reading: LiveReading | null) {
    if (this.live && !reading) {
      this.wipe();
      this.trace = [];
    }
    this.live = reading;
  }

  step(dt: number) {
    this.t += dt;

    if (this.live) {
      const { wet, level } = this.live;
      this.leaking = wet;
      const target = wet || level > 3 ? FILL_START + (Math.max(level, wet ? PREVIEW_WET_AT : 0) / 100) * (FILL_FULL - FILL_START) : 0;
      this.volume += (target - this.volume) * Math.min(1, dt * 0.8);
      this.level = level;
      this.raw = rawFromLevelPct(level);
      this.wet = this.dashboardWet = wet;
      this.dashboardLevel = level;
      if (this.t >= this.nextSample) this.sampleTrace();
      return;
    }

    if (this.mode === 'live') {
      this.volume = Math.max(0, this.volume - 4.5 * dt);
      this.level = this.dashboardLevel = 0;
      this.raw = rawFromLevelPct(0);
      this.wet = this.dashboardWet = false;
      return;
    }

    if (this.leaking) this.volume = Math.min(TRAY_MAX, this.volume + FLOW[this.size] * dt);
    if (this.wiping) {
      this.volume = Math.max(0, this.volume - 4.5 * dt);
      if (this.volume === 0) this.wiping = false;
    }

    if (this.t >= this.nextSample) this.sample();

    for (const p of this.posts) {
      if (p.id > this.delivered && this.t - p.sentAt >= POST_TRAVEL_S) {
        this.delivered = p.id;
        this.dashboardWet = p.wet;
        this.dashboardLevel = levelPctFromRaw(p.raw);
      }
    }
  }

  private sampleTrace() {
    this.nextSample = this.t + SAMPLE_S;
    this.trace.push([this.t, this.level]);
    while (this.trace.length && this.trace[0][0] < this.t - TRACE_SECONDS) this.trace.shift();
  }

  private sample() {
    const covered = Math.max(0, Math.min(1, (this.volume - FILL_START) / (FILL_FULL - FILL_START)));
    const noise = Math.sin(this.t * 7.3) * 0.6 + Math.sin(this.t * 2.9) * 0.6;
    this.level = Math.max(0, Math.min(100, covered * 100 + (covered > 0 ? noise : 0)));
    this.raw = rawFromLevelPct(this.level);
    this.sampleTrace();

    const reads = this.level >= PREVIEW_WET_AT;
    if (reads !== this.candidate) {
      this.candidate = reads;
      this.candidateAt = this.t;
    }
    if (this.candidate !== this.wet && this.t - this.candidateAt >= WET_DEBOUNCE_S) {
      this.wet = this.candidate;
      this.lastLevelPostAt = this.t;
      this.post('change');
    } else if (
      Math.abs(this.level - this.lastPostedLevel) >= LEVEL_CHANGE_PCT &&
      this.t - this.lastLevelPostAt >= LEVEL_MIN_POST_GAP_S
    ) {
      this.lastLevelPostAt = this.t;
      this.post('level');
    }
  }

  private post(event: PreviewPost['event']) {
    this.lastPostedLevel = this.level;
    this.posts = [...this.posts.slice(-4), { id: this.nextId++, wet: this.wet, raw: this.raw, event, sentAt: this.t }];
  }

  snapshot(): PreviewSnapshot {
    const pending = !this.live && this.candidate !== this.wet;
    return {
      t: this.t,
      leaking: this.leaking,
      size: this.size,
      volume: this.volume,
      level: this.level,
      raw: this.raw,
      touching: this.level > 0.5,
      settling: pending ? Math.max(0, WET_DEBOUNCE_S - (this.t - this.candidateAt)) : null,
      wet: this.wet,
      lastPost: this.live ? null : this.posts[this.posts.length - 1] ?? null,
      dashboardWet: this.dashboardWet,
      dashboardLevel: this.dashboardLevel,
      trace: this.trace.slice(),
      live: this.live !== null,
    };
  }
}
