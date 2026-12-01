/** The `field` of a change list entry (R5.3). The values are the names in the API. */
export const ChangeField = {
  TITLE: 'title',
  TAGLINE: 'tagline',
  PRICE: 'price',
  DESCRIPTION: 'description',
  AVAILABILITY: 'availability',
} as const;

export type ChangeField = (typeof ChangeField)[keyof typeof ChangeField];
