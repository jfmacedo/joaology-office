/**
 * How an employee's plan becomes work. In `review`, the only way so far, the
 * CEO accepts every plan. Later choices of the CEO, also for single employees,
 * belong here, so that nothing else has to change.
 */
export type Autonomy = 'review';

/**
 * Every limit of a mission. Nothing else knows these numbers, so they can be
 * changed here, or later chosen for a more capable model.
 */
export interface DelegationRules {
  /** A part of a part of a part. The database allows at most 10. */
  mostDepth: number;
  /** Parts of one mission, on all levels together and for its whole life. */
  mostParts: number;
  /** Parts of one plan: what the CEO can review and a model can plan well. */
  mostPartsAtOnce: number;
  /** Questions of one plan. */
  mostQuestions: number;
  /** Other parts that one part can need. */
  mostNeeds: number;
  /** Characters of all results together that one part is given. */
  longestInput: number;
  /**
   * Characters that a final report is made of: the task, what is remembered and
   * the results of the parts. Short results leave their room to longer ones.
   */
  longestReportInput: number;
  autonomyOf: (agentId: string) => Autonomy;
}

/** The specification, section 7.3, and OD-24 for a single plan. */
export const DELEGATION_RULES: DelegationRules = {
  mostDepth: 3,
  mostParts: 12,
  mostPartsAtOnce: 6,
  mostQuestions: 5,
  mostNeeds: 3,
  // Leaves the local model room for the task and its own text.
  longestInput: 5_000,
  longestReportInput: 5_500,
  autonomyOf: () => 'review',
};
