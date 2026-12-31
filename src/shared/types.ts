export type Language = 'om' | 'am' | 'en';
export type UserRole = 'student' | 'teacher' | 'reviewer' | 'admin';
export type GradeLevel = 9 | 10 | 11 | 12;
export type StudyStream = 'natural' | 'social';
export type SubjectStream = 'natural' | 'social' | 'common' | 'general';
export type RegionLanguage = 'om' | 'am' | 'ti' | 'so' | 'other';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type QuestionType = 'mcq' | 'true_false' | 'numerical';
export type VerificationStatus = 'pending' | 'verified' | 'rejected';
export type ReviewStatus = 'unreviewed' | 'verified' | 'rejected';
export type PublicationStatus = 'draft' | 'published';
export type ExamMode =
  | 'full_mock'
  | 'subject'
  | 'topic'
  | 'practice'
  | 'micro_quiz'
  | 'unit_quiz'
  | 'semester_mid'
  | 'semester_final'
  | 'esslce_sim';
export type MarkingScheme = 'standard' | 'negative_marking';

export const ADMIN_BOOTSTRAP_EMAIL = 'derejesolomon363@gmail.com';

export const FIELD_LIMITS = {
  displayNameMax: 120,
  titleMax: 160,
  notesMax: 500,
  promptMax: 1500,
  explanationMax: 1500,
  summaryMax: 4000,
  chapterMax: 120,
} as const;

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  preferredLanguage: Language;
  gradeLevel?: GradeLevel;
  stream: StudyStream;
  regionLanguage?: RegionLanguage;
  onboardingCompleted?: boolean;
  selectedSubjects?: string[];
  studyGoalHoursPerWeek?: number;
  targetExamDate?: string;
  points: number;
  streak: number;
  examsCompleted: number;
  lastStudyDate?: string;
  lastAttemptId?: string;
  notificationsEnabled: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Subject {
  id: string;
  code: string;
  stream: SubjectStream;
  grades?: GradeLevel[];
  hasStreams?: boolean;
  isPilot?: boolean;
  isSat?: boolean;
  regionSpecific?: boolean;
  unitCount?: number;
  titleEn: string;
  titleOm?: string;
  titleAm?: string;
  descriptionEn?: string;
  descriptionOm?: string;
  descriptionAm?: string;
  chaptersCount: number;
  order: number;
  active: boolean;
}

export interface TeacherClass {
  id: string;
  teacherId: string;
  title: string;
  gradeLevel: GradeLevel;
  stream: StudyStream;
  subjectId: string;
  createdAtMs: number;
  updatedAtMs: number;
  joinCode?: string;
}

export interface ClassAssignment {
  id: string;
  classId: string;
  teacherId: string;
  title: string;
  instructions: string;
  dueAtMs: number;
  createdAtMs: number;
  published: boolean;
}

export interface ClassEnrollment {
  id: string; classId: string; studentId: string; teacherId: string; joinCode: string; joinedAtMs: number;
}
export interface AssignmentSubmission {
  id: string; assignmentId: string; classId: string; teacherId: string; studentId: string;
  responseText: string; submittedAtMs: number; status: 'submitted' | 'graded';
  grade?: number; feedback?: string; gradedAtMs?: number;
}
export interface Lesson {
  id: string;
  subjectId: string;
  gradeLevel?: GradeLevel;
  unitNumber?: number;
  chapterNumber: number;
  chapterTitle: string;
  topicTitle: string;
  estimatedMinutes: number;
  titleEn: string;
  titleOm?: string;
  titleAm?: string;
  summaryEn: string;
  summaryOm?: string;
  summaryAm?: string;
  formulas?: string[];
  contentSource?: string;
  aiGenerated?: boolean;
  reviewStatus?: ReviewStatus;
  approvedLanguages: Language[];
  authorId: string;
  published: boolean;
}

export interface QuestionItem {
  id: string;
  sharedContentId: string;
  subjectId: string;
  gradeLevel?: GradeLevel;
  unitNumber?: number;
  chapter: string;
  topic: string;
  difficulty: Difficulty;
  questionType: QuestionType;
  promptEn: string;
  promptOm?: string;
  promptAm?: string;
  optionsEn?: string[];
  optionsOm?: string[];
  optionsAm?: string[];
  correctAnswer: string;
  explanationEn: string;
  explanationOm?: string;
  explanationAm?: string;
  whyWrongEn?: string;
  whyWrongOm?: string;
  whyWrongAm?: string;
  approvedLanguages: Language[];
  sourceLabel: string;
  aiGenerated?: boolean;
  reviewStatus?: ReviewStatus;
  esslceCoreTopic?: boolean;
  pastPaperFrequency?: number;
  verificationStatus: VerificationStatus;
  publicationStatus: PublicationStatus;
  authorId: string;
}

export interface PublicExamQuestion {
  id: string;
  sharedContentId: string;
  subjectId: string;
  chapter: string;
  topic: string;
  difficulty: Difficulty;
  questionType: QuestionType;
  promptEn: string;
  promptOm?: string;
  promptAm?: string;
  optionsEn?: string[];
  optionsOm?: string[];
  optionsAm?: string[];
  approvedLanguages: Language[];
  sourceLabel: string;
}

export interface ExamCatalogItem {
  id: string;
  titleEn: string;
  titleOm: string;
  titleAm: string;
  subjectId: string;
  stream: SubjectStream;
  mode: ExamMode;
  questionCount: number;
  durationSeconds: number;
  descriptionEn: string;
}

export interface ExamSessionState {
  sessionId: string;
  examId: string;
  examTitle: string;
  subjectId: string;
  mode: ExamMode;
  markingScheme: MarkingScheme;
  durationSeconds: number;
  startedAtMs: number;
  expiresAtMs: number;
  remainingSeconds: number;
  questions: PublicExamQuestion[];
  answers: Record<string, string>;
  flaggedIds: string[];
}

export interface GradedQuestionReview {
  id: string;
  subjectId: string;
  topic: string;
  chapter: string;
  promptEn: string;
  promptOm?: string;
  promptAm?: string;
  optionsEn?: string[];
  optionsOm?: string[];
  optionsAm?: string[];
  approvedLanguages: Language[];
  selectedAnswer: string | null;
  correctAnswer: string;
  isCorrect: boolean;
  isUnanswered: boolean;
  explanationEn: string;
  explanationOm?: string;
  explanationAm?: string;
}

export interface TopicMetric {
  topic: string;
  subjectId: string;
  correct: number;
  total: number;
  percent: number;
}

export interface ExamResultPayload {
  sessionId: string;
  examId: string;
  examTitle: string;
  subjectId: string;
  mode: ExamMode;
  markingScheme: MarkingScheme;
  language: Language;
  questionCount: number;
  answeredCount: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  rawScore: number;
  scorePercent: number;
  durationSeconds: number;
  timeSpentSeconds: number;
  topicSummary: TopicMetric[];
  subjectSummary: TopicMetric[];
  reviews: GradedQuestionReview[];
  submittedAtIso: string;
}

export interface ExamAttemptRecord {
  id: string;
  userId: string;
  examId: string;
  examTitle: string;
  subjectId: string;
  gradeLevel?: GradeLevel;
  mode: ExamMode;
  language: Language;
  markingScheme: MarkingScheme;
  status: 'in_progress' | 'submitted';
  questionCount: number;
  answeredCount: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  rawScore: number;
  scorePercent: number;
  durationSeconds: number;
  timeSpentSeconds: number;
  topicSummary?: TopicMetric[];
  submittedAt?: unknown;
  createdAt?: unknown;
}

export interface StudyPlanItem {
  id: string;
  userId: string;
  subjectId: string;
  title: string;
  notes?: string;
  targetDate: string;
  durationMinutes: number;
  priority: 'low' | 'medium' | 'high';
  completed: boolean;
}

export interface BookmarkItem {
  id: string;
  userId: string;
  targetId: string;
  targetType: 'question' | 'lesson' | 'resource';
  subjectId: string;
  title: string;
}

export interface ResourceItem {
  id: string;
  subjectId: string;
  chapter: string;
  category: 'notes' | 'formula_sheet' | 'revision_guide' | 'practice_pack' | 'video';
  titleEn: string;
  titleOm?: string;
  titleAm?: string;
  descriptionEn: string;
  licenseLabel: string;
  downloadAllowed: boolean;
  verified: boolean;
  resourceUrl?: string;
  authorId: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  category: 'exam' | 'study' | 'lesson' | 'result' | 'announcement' | 'account';
  title: string;
  body: string;
  read: boolean;
  createdAt?: unknown;
}

export interface LeaderboardEntry {
  userId: string;
  displayName: string;
  stream: StudyStream;
  points: number;
  streak: number;
  examsCompleted: number;
}

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  actorRole: UserRole;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt?: unknown;
}

export interface LessonProgressEntry {
  id: string;
  userId: string;
  lessonId: string;
  subjectId: string;
  gradeLevel?: GradeLevel;
  completed: boolean;
}

export interface ExamConfigItem {
  id: string;
  gradeLevel: GradeLevel;
  mode: ExamMode;
  subjectId: string;
  titleEn: string;
  questionCount: number;
  durationSeconds: number;
  active: boolean;
}

export type AppRoute =
  | 'dashboard'
  | 'learn'
  | 'questions'
  | 'exams'
  | 'analytics'
  | 'planner'
  | 'tutor'
  | 'resources'
  | 'community'
  | 'teacher'
  | 'admin'
  | 'settings';
