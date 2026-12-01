/** The names of the four tables (plan section 4). */
export const TableName = {
  COMPETITORS: 'competitors',
  LISTINGS: 'listings',
  SNAPSHOTS: 'snapshots',
  LLM_USAGE: 'llm_usage',
} as const;

export type TableName = (typeof TableName)[keyof typeof TableName];
