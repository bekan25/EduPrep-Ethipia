import { getFirestore } from 'firebase-admin/firestore';
import { adminApp } from './authMiddleware.ts';
import type { TopicEvidence } from '../src/shared/adaptiveLearning.ts';

export async function loadUserTopicEvidence(uid: string): Promise<TopicEvidence[]> {
  const snapshot = await getFirestore(adminApp).collection('examAttempts')
    .where('userId', '==', uid)
    .where('status', '==', 'submitted')
    .limit(100)
    .get();
  const evidence: TopicEvidence[] = [];
  for (const attempt of snapshot.docs) {
    const data = attempt.data();
    const rawTime = data.submittedAt ?? data.createdAt;
    const answeredAtMs = rawTime && typeof rawTime.toMillis === 'function' ? rawTime.toMillis() : Date.now();
    const metrics = Array.isArray(data.topicSummary) ? data.topicSummary : [];
    for (const metric of metrics) {
      if (!metric || typeof metric.topic !== 'string' || typeof metric.subjectId !== 'string') continue;
      const total = Math.max(0, Math.min(100, Number(metric.total) || 0));
      const correct = Math.max(0, Math.min(total, Number(metric.correct) || 0));
      for (let index = 0; index < total; index += 1) {
        evidence.push({
          topicId: metric.topic,
          subjectId: metric.subjectId,
          correct: index < correct,
          difficulty: 'medium',
          answeredAtMs,
        });
      }
    }
  }
  return evidence;
}
