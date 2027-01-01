import { getFirestore } from 'firebase-admin/firestore';
import { adminApp } from './authMiddleware.ts';
import type { GradeLevel, QuestionItem, StudyStream } from '../src/shared/types.ts';

const NATURAL_SUBJECTS = new Set(['math', 'english', 'aptitude', 'physics', 'chemistry', 'biology', 'agriculture']);
const SOCIAL_SUBJECTS = new Set(['math', 'english', 'history', 'geography', 'economics', 'aptitude']);
const COMMON_SUBJECTS = new Set(['math', 'english', 'aptitude']);

export interface ExamQuestionSelection {
  examId: string;
  gradeLevel: GradeLevel;
  stream: StudyStream;
  questionCount: number;
  subjectId?: string;
  requireAllLanguages?: boolean;
}

/** Load only human-verified, published Firestore questions for live examinations. */
export async function loadPublishedExamQuestions(selection: ExamQuestionSelection): Promise<QuestionItem[]> {
  const db = getFirestore(adminApp);
  const snapshot = await db.collection('questions')
    .where('publicationStatus', '==', 'published')
    .where('verificationStatus', '==', 'verified')
    .limit(500)
    .get();
  const allowedSubjects = selection.stream === 'natural' ? NATURAL_SUBJECTS : SOCIAL_SUBJECTS;
  const questions = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as QuestionItem)
    .filter((question) => {
      if ((question.gradeLevel ?? 12) !== selection.gradeLevel) return false;
      if (selection.examId === 'exam-full-natural' && !NATURAL_SUBJECTS.has(question.subjectId)) return false;
      if (selection.examId === 'exam-social-mock' && !SOCIAL_SUBJECTS.has(question.subjectId)) return false;
      if (selection.subjectId && selection.subjectId !== 'all' && question.subjectId !== selection.subjectId) return false;
      if (selection.requireAllLanguages && (!Array.isArray(question.approvedLanguages) || !['en', 'om', 'am'].every((lang) => question.approvedLanguages.includes(lang as 'en' | 'om' | 'am')))) return false;
      if (selection.examId === 'exam-esslce-full' || selection.examId === 'exam-full-natural' || selection.examId === 'exam-social-mock' || selection.examId === 'exam-quick-multilingual') return true;
      return allowedSubjects.has(question.subjectId) || COMMON_SUBJECTS.has(question.subjectId);
    });
  return questions.slice(0, Math.max(1, Math.min(selection.questionCount, questions.length)));
}


/** Load approved questions for the student practice bank. Answer fields stay server-side. */
export async function loadPublishedQuestionBank(gradeLevel: GradeLevel): Promise<QuestionItem[]> {
  const db = getFirestore(adminApp);
  const snapshot = await db.collection('questions')
    .where('publicationStatus', '==', 'published')
    .where('verificationStatus', '==', 'verified')
    .limit(500)
    .get();
  return snapshot.docs
    .map((item) => ({ id: item.id, ...item.data() }) as QuestionItem)
    .filter((question) => (question.gradeLevel ?? 12) === gradeLevel);
}

/** Fetch one approved question only when a student explicitly requests its answer. */
export async function loadPublishedQuestionById(questionId: string): Promise<QuestionItem | null> {
  const db = getFirestore(adminApp);
  const snapshot = await db.collection('questions').doc(questionId).get();
  if (!snapshot.exists) return null;
  const question = { id: snapshot.id, ...snapshot.data() } as QuestionItem;
  if (question.publicationStatus !== 'published' || question.verificationStatus !== 'verified') return null;
  return question;
}
