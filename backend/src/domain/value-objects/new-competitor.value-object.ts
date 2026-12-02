/** The values of a competitor that the system does not track yet. It has no internal identity. */
export interface NewCompetitor {
  readonly publicId: string;
  readonly createdAt: Date;
  readonly dueAt: Date;
}
