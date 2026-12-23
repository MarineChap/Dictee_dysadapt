import { segmentText } from './segment';
import { DEFAULT_SPEECH, type Dictation } from './types';

/** Shown in DysAdapt's blog article on dictation, in a frame (`#/eleve/exemple`). */
const TEXT =
  'Ce matin, la rivière est calme. Un héron attend au milieu des roseaux. Soudain, un poisson saute et disparaît.';

export const EXAMPLE_DICTATION: Dictation = {
  id: 'exemple',
  title: 'La dictée du héron',
  createdAt: 0,
  updatedAt: 0,
  sourceText: TEXT,
  segments: segmentText(TEXT).map((text, index) => ({ id: `exemple-${index}`, text })),
  speech: DEFAULT_SPEECH,
  showWordCount: true,
  allowReveal: false,
};
