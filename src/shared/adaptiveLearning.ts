export type EvidenceDifficulty = 'easy' | 'medium' | 'hard';
export interface TopicEvidence {
  topicId: string;
  subjectId: string;
  correct: boolean;
  difficulty: EvidenceDifficulty;
  answeredAtMs: number;
}
export interface TopicMastery {
  topicId: string;
  subjectId: string;
  score: number;
  confidence: number;
  attempts: number;
  lastPracticedAtMs: number | null;
  status: 'not_assessed' | 'needs_work' | 'developing' | 'strong';
}
export interface AdaptiveStudyTask {
  topicId: string;
  subjectId: string;
  priority: 'high' | 'medium' | 'low';
  reason: string;
  suggestedMinutes: number;
  dueAtMs: number;
}

const DIFFICULTY_WEIGHT: Record<EvidenceDifficulty, number> = { easy: 0.8, medium: 1, hard: 1.2 };

/**
 * Explainable mastery estimate: recency-weighted accuracy with a small neutral prior.
 * Confidence is deliberately separate so a single correct answer cannot look like mastery.
 */
export function calculateTopicMastery(evidence: TopicEvidence[], nowMs = Date.now()): TopicMastery[] {
  const groups = new Map<string, TopicEvidence[]>();
  for (const item of evidence) {
    const key = item.subjectId + '::' + item.topicId;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups.values()].map((items): TopicMastery => {
    const latest = Math.max(...items.map((item) => item.answeredAtMs));
    let weightedCorrect = 1.5;
    let weightedTotal = 3;
    for (const item of items) {
      const ageDays = Math.max(0, (nowMs - item.answeredAtMs) / 86_400_000);
      const recency = Math.pow(0.5, ageDays / 30);
      const weight = recency * DIFFICULTY_WEIGHT[item.difficulty];
      weightedTotal += weight;
      if (item.correct) weightedCorrect += weight;
    }
    const score = Math.round((weightedCorrect / weightedTotal) * 100);
    const confidence = Math.min(1, items.length / 8);
    return {
      topicId: items[0].topicId,
      subjectId: items[0].subjectId,
      score,
      confidence: Math.round(confidence * 100) / 100,
      attempts: items.length,
      lastPracticedAtMs: latest,
      status: items.length < 2 ? 'developing' : score < 55 ? 'needs_work' : score < 80 ? 'developing' : 'strong',
    };
  }).sort((a, b) => a.score - b.score);
}

export function buildAdaptiveStudyPlan(
  mastery: TopicMastery[],
  options: { nowMs?: number; minutesPerDay?: number; maxTasks?: number } = {},
): AdaptiveStudyTask[] {
  const nowMs = options.nowMs ?? Date.now();
  const minutesPerDay = Math.max(10, Math.min(240, options.minutesPerDay ?? 45));
  const maxTasks = Math.max(1, Math.min(12, options.maxTasks ?? 5));
  return [...mastery]
    .sort((a, b) => {
      const aRecency = a.lastPracticedAtMs === null ? Number.POSITIVE_INFINITY : nowMs - a.lastPracticedAtMs;
      const bRecency = b.lastPracticedAtMs === null ? Number.POSITIVE_INFINITY : nowMs - b.lastPracticedAtMs;
      return (a.score - b.score) || (bRecency - aRecency);
    })
    .slice(0, maxTasks)
    .map((item, index) => {
      const stale = item.lastPracticedAtMs === null || nowMs - item.lastPracticedAtMs > 7 * 86_400_000;
      const priority = item.score < 55 || item.attempts < 2 ? 'high' : item.score < 80 || stale ? 'medium' : 'low';
      const reason = item.attempts < 2
        ? 'More practice is needed before mastery can be estimated confidently.'
        : item.score < 55
          ? 'Recent evidence shows this topic needs focused revision.'
          : stale
            ? 'Review this topic to refresh learning after a practice gap.'
            : 'Continue spaced practice to maintain strong understanding.';
      return {
        topicId: item.topicId,
        subjectId: item.subjectId,
        priority,
        reason,
        suggestedMinutes: Math.max(10, Math.round(minutesPerDay / Math.max(1, Math.min(maxTasks, 4)))),
        dueAtMs: nowMs + index * 3_600_000,
      };
    });
}

export function estimateReadiness(mastery: TopicMastery[]): { score: number | null; coverage: number; confidence: number } {
  if (mastery.length === 0) return { score: null, coverage: 0, confidence: 0 };
  const score = Math.round(mastery.reduce((sum, item) => sum + item.score, 0) / mastery.length);
  const confidence = mastery.reduce((sum, item) => sum + item.confidence, 0) / mastery.length;
  const coverage = Math.round((mastery.filter((item) => item.attempts > 0).length / mastery.length) * 100);
  return { score, coverage, confidence: Math.round(confidence * 100) / 100 };
}
