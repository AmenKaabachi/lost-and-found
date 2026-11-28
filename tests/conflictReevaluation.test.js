import test from 'node:test';
import assert from 'node:assert/strict';

import { getConflictReevaluationDecision } from '../backend/src/modules/matching/conflictRelaunchService.js';
import { TypeConflitMatching } from '../backend/src/models/enums.js';

const match = (id, score) => ({
  score,
  correspondence: { _id: id }
});

test('resumes proposals when an equal-score conflict has one qualified best score', () => {
  const decision = getConflictReevaluationDecision(
    TypeConflitMatching.EGALITE_SCORE,
    [match('best', 82), match('other', 70)],
    55
  );

  assert.equal(decision.shouldResumeProposals, true);
  assert.equal(decision.bestMatch.correspondence._id, 'best');
});

test('keeps an equal-score conflict open when recalculation is still tied', () => {
  const decision = getConflictReevaluationDecision(
    TypeConflitMatching.EGALITE_SCORE,
    [match('first', 82), match('second', 82)],
    55
  );

  assert.equal(decision.shouldResumeProposals, false);
  assert.equal(decision.allBelowThreshold, false);
});

test('keeps an equal-score conflict open when the best score is below threshold', () => {
  const decision = getConflictReevaluationDecision(
    TypeConflitMatching.EGALITE_SCORE,
    [match('best', 54), match('other', 40)],
    55
  );

  assert.equal(decision.shouldResumeProposals, false);
  assert.equal(decision.allBelowThreshold, true);
});

test('cancels a user-disagreement conflict when every recalculated score is below threshold', () => {
  const decision = getConflictReevaluationDecision(
    TypeConflitMatching.DESACCORD_UTILISATEURS,
    [match('first', 54), match('second', 40)],
    55
  );

  assert.equal(decision.shouldResumeProposals, false);
  assert.equal(decision.allBelowThreshold, true);
});

test('never resolves a user disagreement from scores alone', () => {
  const decision = getConflictReevaluationDecision(
    TypeConflitMatching.DESACCORD_UTILISATEURS,
    [match('best', 99), match('other', 10)],
    55
  );

  assert.equal(decision.shouldResumeProposals, false);
});
