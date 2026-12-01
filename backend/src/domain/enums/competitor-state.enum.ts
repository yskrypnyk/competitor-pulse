/** The state of a competitor (R1.9). */
export const CompetitorState = {
  ACTIVE: 'ACTIVE',
  PAUSED: 'PAUSED',
} as const;

export type CompetitorState = (typeof CompetitorState)[keyof typeof CompetitorState];
