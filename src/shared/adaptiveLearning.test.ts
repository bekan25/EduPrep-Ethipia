import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAdaptiveStudyPlan, calculateTopicMastery, estimateReadiness } from './adaptiveLearning.ts';

test('mastery remains cautious with a single attempt', () => {
  const result = calculateTopicMastery([{ topicId: 'fractions', subjectId: 'math', correct: true, difficulty: 'easy', answeredAtMs: 1_000 }], 1_000);
  assert.equal(result.length, 1);
  assert.equal(result[0].confidence, 0.13);
  assert.equal(result[0].status, 'developing');
});

test('weak topics are prioritized in the study plan', () => {
  const mastery = calculateTopicMastery([
    { topicId: 'algebra', subjectId: 'math', correct: false, difficulty: 'medium', answeredAtMs: 1000 },
    { topicId: 'algebra', subjectId: 'math', correct: false, difficulty: 'hard', answeredAtMs: 2000 },
    { topicId: 'geometry', subjectId: 'math', correct: true, difficulty: 'hard', answeredAtMs: 2000 },
    { topicId: 'geometry', subjectId: 'math', correct: true, difficulty: 'hard', answeredAtMs: 3000 },
  ], 3000);
  const plan = buildAdaptiveStudyPlan(mastery, { nowMs: 3000, maxTasks: 2 });
  assert.equal(plan[0].topicId, 'algebra');
  assert.equal(plan[0].priority, 'high');
});

test('readiness is null until evidence exists', () => {
  assert.deepEqual(estimateReadiness([]), { score: null, coverage: 0, confidence: 0 });
});
