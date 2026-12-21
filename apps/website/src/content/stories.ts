/**
 * Member stories shown on /stories.
 *
 * Typed so this module can later be replaced by a CMS fetch with the same shape.
 *
 * TODO(client): Every story below is an ILLUSTRATIVE PLACEHOLDER. Replace with
 * real member stories only after written consent has been recorded in the
 * consent registry (Kenya DPA 2019) and the text has been clinically reviewed.
 * Do not publish real outcome numbers without the member's explicit consent.
 */

export type StoryStatus = 'illustrative' | 'consented';

export interface StoryOutcome {
  /** What was tracked, in plain language. */
  label: string;
  /** Qualitative direction of change; real figures are added only for consented stories. */
  change: string;
}

export interface MemberStory {
  slug: string;
  /** First name or pseudonym only. */
  name: string;
  /** Broad context only, never identifying details. */
  context: string;
  focus: string;
  stageReached: 'Discovery' | 'Commitment' | 'Level Up' | 'Optimise' | 'Freedom';
  summary: string;
  quote: string;
  outcomes: StoryOutcome[];
  status: StoryStatus;
}

export const STORIES: readonly MemberStory[] = [
  {
    slug: 'sammy',
    name: 'Sammy',
    context: 'Working professional, Nairobi',
    focus: 'Waist and fasting blood sugar',
    stageReached: 'Freedom',
    summary:
      'A desk job and late dinners had crept up on him. With a moderate meal track built around ugali portions he could live with, he kept his daily check-in to under a minute and let his clinician adjust the plan as his scorecard moved.',
    quote: 'Illustrative quote: placeholder until a consented member story is supplied.',
    outcomes: [
      { label: 'Waist-to-height ratio', change: 'Moved toward the healthier band (illustrative)' },
      { label: 'Fasting blood sugar', change: 'Trended down across 90 days (illustrative)' },
    ],
    status: 'illustrative',
  },
  {
    slug: 'tabitha',
    name: 'Tabitha',
    context: 'Mother of three, Kiambu',
    focus: 'Family meals and energy',
    stageReached: 'Optimise',
    summary:
      'She set the household meal plan once each weekend and confirmed or swapped each day in a single tap, so the whole family ate the same Kenyan staples, adjusted rather than replaced.',
    quote: 'Illustrative quote: placeholder until a consented member story is supplied.',
    outcomes: [
      { label: 'Weekly meal plan adherence', change: 'Most planned meals confirmed (illustrative)' },
      { label: 'Self-reported energy', change: 'Improved in weekly check-ins (illustrative)' },
    ],
    status: 'illustrative',
  },
  {
    slug: 'leah',
    name: 'Leah',
    context: 'Young professional, Nakuru',
    focus: 'Metabolic and fertility wellness',
    stageReached: 'Level Up',
    summary:
      'She joined to understand how insulin resistance relates to her cycle. Her clinician reviewed her baseline before her program started, and every report she received was checked by a clinician first.',
    quote: 'Illustrative quote: placeholder until a consented member story is supplied.',
    outcomes: [
      { label: 'HOMA-IR (calculated by her clinician)', change: 'Reviewed at baseline and follow-up (illustrative)' },
      { label: 'Cycle tracking', change: 'Logged consistently (illustrative)' },
    ],
    status: 'illustrative',
  },
  {
    slug: 'martin',
    name: 'Martin',
    context: 'Retired teacher, Nyeri',
    focus: 'Blood pressure and triglycerides',
    stageReached: 'Commitment',
    summary:
      'He preferred his phone to a computer, so he used the Android app, which keeps working when the network drops and syncs his entries later. His clinician watched his markers and kept his track steady.',
    quote: 'Illustrative quote: placeholder until a consented member story is supplied.',
    outcomes: [
      { label: 'Blood pressure', change: 'Monitored weekly with his clinician (illustrative)' },
      { label: 'Triglycerides', change: 'Rechecked at follow-up (illustrative)' },
    ],
    status: 'illustrative',
  },
];

export function getStories(): readonly MemberStory[] {
  return STORIES;
}
