// The timeline of the share video: a seed, the plant growing through every
// stage it has reached while a day counter runs, the plant as it is today,
// then an invitation. Pure: no browser, so it can be unit tested.
import { KIND_RULES } from "./gardenConstants";
import { kindOf, stageFor } from "./gardenRules";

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
/** How long the trunk or stem of a new stage takes to appear, and words take to fade in. */
const POP_S = 0.3;
/**
 * The drawing of the stage before stays underneath while the new one's leaves
 * open over it, then fades away between these shares of the new stage.
 */
const OLD_FADES_FROM = 0.4;
const OLD_GONE_BY = 0.75;
const FADE_S = 0.5;

export interface VideoPlan {
  species: string;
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

export function videoPlan(species: string, growthDays: number): VideoPlan {
  const stage = stageFor(species, growthDays);
  const perStage = stage ? Math.min(STAGE_MAX_S, Math.max(STAGE_MIN_S, GROW_S / stage)) : 0;
  const growAt = SEED_S;
  const todayAt = growAt + perStage * stage;
  const inviteAt = todayAt + TODAY_S;
  return { species, growthDays, stage, perStage, growAt, todayAt, inviteAt, total: inviteAt + INVITE_S };
}

export interface VideoMoment {
  /** The stage to draw. */
  stage: number;
  /** The stage it is growing out of, while that drawing is still showing. */
  from: number | null;
  /** 1 to 0: how solid the drawing of the stage before still is. */
  old: number;
  /** 0 to 1: how far the trunk or stem of the new stage has appeared. */
  pop: number;
  /** 0 to 1: how far the plant has grown through this stage (1 once it has stopped). */
  within: number;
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
    return { stage, from: null, old: 0, pop: 1, within: 1, day: growthDays, name, invite };
  }
  if (t < plan.growAt) {
    return { stage: 0, from: null, old: 0, pop: 1, within: 1, day: Math.min(1, growthDays), name: 0, invite: 0 };
  }
  const at = (t - plan.growAt) / perStage;
  const i = Math.min(stage, 1 + Math.floor(at));
  const within = at - (i - 1);
  const from = KIND_RULES[kindOf(plan.species)].stagesFrom;
  const first = from[i];
  const last = i < stage ? from[i + 1] : growthDays;
  const old = 1 - unit((within - OLD_FADES_FROM) / (OLD_GONE_BY - OLD_FADES_FROM));
  return {
    stage: i,
    from: old > 0 ? i - 1 : null,
    old,
    pop: unit((within * perStage) / POP_S),
    within,
    day: Math.floor(first + (last - first) * within),
    name: 0,
    invite: 0,
  };
}
