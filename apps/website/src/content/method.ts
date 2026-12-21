/**
 * Copy for the five-stage Afyattude framework and the markers explained on /method.
 * TODO(client): stage descriptions are plain-language summaries pending review by
 * Afya Watch Institute against the Afyattude! Insulin Reset Journal.
 */

export interface Stage {
  number: number;
  name: 'Discovery' | 'Commitment' | 'Level Up' | 'Optimise' | 'Freedom';
  summary: string;
}

export const STAGES: readonly Stage[] = [
  {
    number: 1,
    name: 'Discovery',
    summary:
      'Take an honest baseline: your 7-marker scorecard, your usual meals and your reasons for starting, written down in a Letter to your Future Self.',
  },
  {
    number: 2,
    name: 'Commitment',
    summary:
      'Settle into a rhythm: a meal track agreed with your clinician, a weekly family meal plan and a daily check-in that takes less than a minute.',
  },
  {
    number: 3,
    name: 'Level Up',
    summary:
      'Build on what is working. Weekly themes introduce new habits one at a time, and your clinician can adjust your track as your entries come in.',
  },
  {
    number: 4,
    name: 'Optimise',
    summary:
      'Fine-tune with your clinician using your own trends: what you eat, how you fast, and how your markers respond.',
  },
  {
    number: 5,
    name: 'Freedom',
    summary:
      'Leave the 90 days with habits you understand and can keep, and open the letter you wrote to yourself on day one.',
  },
];

export const SCORECARD_MARKERS: readonly string[] = [
  'Waist circumference',
  'Blood pressure',
  'Fasting blood sugar',
  'HbA1c',
  'Fasting insulin',
  'Triglycerides',
  'HDL cholesterol',
];

export const KENYAN_STAPLES: readonly string[] = [
  'Ugali',
  'Sukuma wiki',
  'Nduma (arrowroot)',
  'Fermented millet uji',
  'Mursik',
  'Githeri',
  'Mukimo',
  'Omena',
  'Tilapia',
  'Nyama choma',
  'Matoke',
  'Ndengu (green grams)',
  'Cowpeas',
  'Avocado',
  'Eggs',
  'Chai',
];
