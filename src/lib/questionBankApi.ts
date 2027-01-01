import type { GradeLevel, PublicExamQuestion, QuestionItem } from '../shared/types.ts';
import { apiFetch } from './apiClient.ts';

export interface QuestionAnswer {
  id: string;
  correctAnswer: string;
  explanationEn: string;
  explanationOm?: string;
  explanationAm?: string;
  whyWrongEn?: string;
  whyWrongOm?: string;
  whyWrongAm?: string;
}

export async function fetchStudentQuestionBank(grade: GradeLevel): Promise<QuestionItem[]> {
  const response = await apiFetch(`/api/questions?grade=${grade}`);
  if (!response.ok) throw new Error('Unable to load the published question bank.');
  const payload = await response.json() as { questions: PublicExamQuestion[] };
  // This cast preserves the existing component contract; answer fields are absent at runtime.
  return payload.questions as QuestionItem[];
}

export async function revealStudentQuestionAnswer(questionId: string): Promise<QuestionAnswer> {
  const response = await apiFetch(`/api/questions/${encodeURIComponent(questionId)}/answer`);
  if (!response.ok) throw new Error('Unable to retrieve this answer right now.');
  return response.json() as Promise<QuestionAnswer>;
}
