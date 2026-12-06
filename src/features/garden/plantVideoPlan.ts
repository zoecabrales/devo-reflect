// The timeline of the share video: a seed, the plant growing through every
// stage it has reached while a day counter runs, the plant as it is today,
// then an invitation. Pure: no browser, so it can be unit tested.
import { STAGES } from "./gardenConstants";
import { stageFor } from "./gardenRules";

export const VIDEO_FPS = 30;

/** Seconds on the seed before anything grows. */
const SEED_S = 1;
/** Seconds for all the growing together, and the limits for one stage. */
const GROW_S = 4;
const STAGE_MIN_S = 0.55;
const STAGE_MAX_S = 1.2;
/** Seconds on the plant as it is today, then on the invitation. */
const TODAY_S = 2.2;
const INVITE_S = 2.2;
/** How long a new stage takes to appear, and words take to fade in. */
const POP_S = 0.4;
const FADE_S = 0.5;

export interface VideoPlan {
  growthDays: number;
  /** The stage the plant has reached. */
  stage: number;
  /** Seconds each stage after the seed is shown while growing. */
  perStage: number;
  /** When each part starts, in seconds, and the full length. */
  growAt: number;
  todayAt: number;
  inviteAt: number;
  total: number;
}

export function videoPlan(growthDays: number): VideoPlan {
  const stage = stageFor(growthDays).index;
  const perStage = stage ? Math.min(STAGE_MAX_S, Math.max(STAGE_MIN_S, GROW_S / stage)) : 0;
  const growAt = SEED_S;
  const todayAt = growAt + perStage * stage;
  const inviteAt = todayAt + TODAY_S;
  return { growthDays, stage, perStage, growAt, todayAt, inviteAt, total: inviteAt + INVITE_S };
}

export interface VideoMoment {
  /** The stage to draw. */
  stage: number;
  /** The stage it is growing out of, while `pop` is below 1. */
  from: number | null;
  /** 0 to 1: how far the new stage has appeared. */
  pop: number;
  /** The number on the day counter. */
  day: number;
  /** 0 to 1: how visible the plant's name and stage are. */
  name: number;
  /** 0 to 1: how visible the invitation is. */
  invite: number;
}

const unit = (x: number) => Math.min(1, Math.max(0, x));

/** What the video shows `t` seconds in. */
export function videoMomentAt(plan: VideoPlan, t: number): VideoMoment {
  const { growthDays, stage, perStage } = plan;
  const invite = unit((t - plan.inviteAt) / FADE_S);
  if (t >= plan.todayAt || stage === 0) {
    const name = t < plan.todayAt ? 0 : unit((t - plan.todayAt) / FADE_S) * (1 - invite);
    const pop = stage ? unit((t - plan.todayAt + perStage) / POP_S) : 1;
    return { stage, from: pop < 1 ? stage - 1 : null, pop, day: growthDays, name, invite };
  }
  if (t < plan.growAt) {
    return { stage: 0, from: null, pop: 1, day: Math.min(1, growthDays), name: 0, invite: 0 };
  }
  const at = (t - plan.growAt) / perStage;
  const i = Math.min(stage, 1 + Math.floor(at));
  const within = at - (i - 1);
  const first = STAGES[i].from;
  const last = i < stage ? STAGES[i + 1].from : growthDays;
  const pop = unit((within * perStage) / POP_S);
  return {
    stage: i,
    from: pop < 1 ? i - 1 : null,
    pop,
    day: Math.floor(first + (last - first) * within),
    name: 0,
    invite: 0,
  };
}
