import type { MeetingLimits } from '@office/shared';

/**
 * Every limit of a meeting. Nothing else knows these numbers: the questions to
 * the model, all checks and the page take them from here. So they can be
 * changed here, or later chosen for a more capable AI provider. A longer answer
 * than `ai.ts` allows also needs a higher limit there.
 */
export interface MeetingRules extends MeetingLimits {
  /** Meetings that have not ended, also drafts. */
  mostOpen: number;
  /** Characters of one contribution that the others are given. */
  longestContribution: number;
  /** Words that the model is asked for. */
  wordsPerContribution: number;
  /** Characters of the description of a linked task. */
  longestTask: number;
  mostDecisions: number;
  mostQuestions: number;
  mostActions: number;
  /** The same for an answer to the CEO. */
  longestReply: number;
  wordsPerAnswer: number;
  /**
   * Characters of a whole request. If a discussion needs more, the older texts
   * of the employees are shortened for it, down to `shortestText`. Remarks of
   * the CEO never are.
   */
  longestRequest: number;
  shortestText: number;
  /** The most that the AI may write for each. */
  contributionTokens: number;
  answerTokens: number;
  minutesTokens: number;
  proposalTokens: number;
}

/**
 * Approved in OD-25. Chosen so that the longest discussion should fit into what
 * the small local model can read at once, together with its answer. If it ever
 * doesn't, the provider refuses it and the meeting waits with that reason.
 */
export const MEETING_RULES: MeetingRules = {
  fewestParticipants: 2,
  mostParticipants: 6,
  // The specification, section 7.3. The minutes come on top.
  mostTurns: 6,
  mostAgendaPoints: 5,
  mostRunning: 1,
  // Counted apart from the contributions and from each other.
  mostRemarks: 10,
  mostAnswers: 6,
  longestRemark: 300,
  mostOpen: 50,
  longestContribution: 1_000,
  wordsPerContribution: 100,
  longestReply: 600,
  wordsPerAnswer: 60,
  // Measured with dense Portuguese: about 2.7 characters for each token. With
  // every limit reached there is still room for the whole minutes.
  longestRequest: 8_000,
  shortestText: 70,
  longestTask: 1_200,
  mostDecisions: 6,
  mostQuestions: 5,
  mostActions: 6,
  contributionTokens: 280,
  answerTokens: 200,
  minutesTokens: 1_024,
  proposalTokens: 512,
};
