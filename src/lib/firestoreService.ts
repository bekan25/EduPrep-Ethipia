import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  CORE_SUBJECTS,
  CURRICULUM_SUBJECT_CATALOG,
  getSubjectsForGradeAndStream,
  SAMPLE_LESSONS,
  SAMPLE_QUESTIONS,
  SAMPLE_RESOURCES,
} from '../shared/curriculum.ts';
import {
  ADMIN_BOOTSTRAP_EMAIL,
  type AuditLogEntry,
  type ClassAssignment,
  type ClassEnrollment,
  type AssignmentSubmission,
  type BookmarkItem,
  type ExamAttemptRecord,
  type ExamResultPayload,
  type GradeLevel,
  type Language,
  type LeaderboardEntry,
  type Lesson,
  type LessonProgressEntry,
  type NotificationItem,
  type QuestionItem,
  type RegionLanguage,
  type ResourceItem,
  type StudyPlanItem,
  type StudyStream,
  type TeacherClass,
  type Subject,
  type UserProfile,
  type UserRole,
} from '../shared/types.ts';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import { isValidClassJoinCode, validateAssignmentGrade, validateAssignmentResponse } from '../shared/classroom.ts';

export function isBootstrapAdmin(email?: string | null): boolean {
  return Boolean(email && email.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL.toLowerCase());
}

export function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
}

function timestampMillis(value: unknown): number {
  if (value && typeof value === 'object' && 'toMillis' in value && typeof (value as { toMillis?: unknown }).toMillis === 'function') {
    return (value as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function ensureUserProfile(
  user: User,
  preferredLanguage: Language = 'en',
): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    if (!user.emailVerified) {
      throw new Error('Your Google account email must be verified before creating a profile.');
    }
    const role: UserRole = isBootstrapAdmin(user.email) ? 'admin' : 'student';
    const profile: UserProfile = {
      uid: user.uid,
      displayName: (user.displayName || user.email?.split('@')[0] || 'Student').slice(0, 120),
      email: (user.email || '').slice(0, 200),
      role,
      preferredLanguage,
      gradeLevel: 12,
      stream: 'natural',
      onboardingCompleted: false,
      selectedSubjects: ['math', 'physics', 'chemistry', 'biology', 'english', 'aptitude'],
      studyGoalHoursPerWeek: 12,
      targetExamDate: '2027-06-15',
      points: 0,
      streak: 1,
      examsCompleted: 0,
      lastStudyDate: new Date().toISOString().slice(0, 10),
      notificationsEnabled: true,
    };
    const batch = writeBatch(db);
    batch.set(ref, {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    // Also mirror safe non-PII public leaderboard entry
    batch.set(doc(db, 'leaderboards', user.uid), {
      userId: user.uid,
      displayName: profile.displayName.slice(0, 80),
      stream: profile.stream,
      points: 0,
      streak: 1,
      examsCompleted: 0,
      updatedAt: serverTimestamp(),
    });
    // Welcome notification
    const notifId = `welcome-${sanitizeId(user.uid)}`.slice(0, 64);
    batch.set(doc(db, 'notifications', notifId), {
      userId: user.uid,
      category: 'announcement',
      title: 'Welcome to EduPrep Ethiopia',
      body: 'Start with a short practice mock exam or switch languages anytime using OM, AM, or EN.',
      read: false,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<{
    displayName: string;
    preferredLanguage: Language;
    gradeLevel: GradeLevel;
    stream: StudyStream;
    regionLanguage: RegionLanguage;
    onboardingCompleted: boolean;
    selectedSubjects: string[];
    studyGoalHoursPerWeek: number;
    targetExamDate: string;
    notificationsEnabled: boolean;
    points: number;
    streak: number;
    examsCompleted: number;
    lastStudyDate: string;
  }>,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserProfileAndLeaderboard(
  profile: UserProfile,
  updates: {
    displayName: string;
    preferredLanguage: Language;
    gradeLevel?: GradeLevel;
    stream: StudyStream;
    regionLanguage?: RegionLanguage;
    onboardingCompleted?: boolean;
    selectedSubjects?: string[];
    studyGoalHoursPerWeek: number;
    targetExamDate: string;
    notificationsEnabled: boolean;
  },
): Promise<void> {
  const path = `users/${profile.uid}`;
  try {
    const batch = writeBatch(db);
    const profilePatch: Record<string, unknown> = {
      displayName: updates.displayName,
      preferredLanguage: updates.preferredLanguage,
      stream: updates.stream,
      studyGoalHoursPerWeek: updates.studyGoalHoursPerWeek,
      targetExamDate: updates.targetExamDate,
      notificationsEnabled: updates.notificationsEnabled,
      updatedAt: serverTimestamp(),
    };
    if (updates.gradeLevel !== undefined) {
      profilePatch.gradeLevel = updates.gradeLevel;
    }
    if (updates.regionLanguage !== undefined) {
      profilePatch.regionLanguage = updates.regionLanguage;
    }
    if (updates.onboardingCompleted !== undefined) {
      profilePatch.onboardingCompleted = updates.onboardingCompleted;
    }
    if (updates.selectedSubjects !== undefined) {
      profilePatch.selectedSubjects = updates.selectedSubjects;
    }
    batch.update(doc(db, 'users', profile.uid), profilePatch);
    if (updates.displayName !== profile.displayName || updates.stream !== profile.stream) {
      batch.set(
        doc(db, 'leaderboards', profile.uid),
        {
          userId: profile.uid,
          displayName: updates.displayName.slice(0, 80),
          stream: updates.stream,
          points: Math.max(0, profile.points),
          streak: Math.max(0, profile.streak),
          examsCompleted: Math.max(0, profile.examsCompleted),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncLeaderboardEntry(entry: LeaderboardEntry): Promise<void> {
  const path = `leaderboards/${entry.userId}`;
  try {
    await setDoc(
      doc(db, 'leaderboards', entry.userId),
      {
        userId: entry.userId,
        displayName: entry.displayName.slice(0, 80),
        stream: entry.stream,
        points: Math.max(0, entry.points),
        streak: Math.max(0, entry.streak),
        examsCompleted: Math.max(0, entry.examsCompleted),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function seedInitialCurriculum(actorUid: string): Promise<void> {
  try {
    const [existingQSnap, existingRSnap] = await Promise.all([
      getDocs(query(collection(db, 'questions'), limit(120))),
      getDocs(query(collection(db, 'resources'), limit(60))),
    ]);
    const existingQIds = new Set(existingQSnap.docs.map((d) => d.id));
    const existingRIds = new Set(existingRSnap.docs.map((d) => d.id));

    const batch = writeBatch(db);
    for (const s of CORE_SUBJECTS) {
      batch.set(doc(db, 'subjects', s.id), {
        code: s.code,
        stream: s.stream,
        titleEn: s.titleEn,
        titleOm: s.titleOm ?? '',
        titleAm: s.titleAm ?? '',
        descriptionEn: s.descriptionEn ?? '',
        descriptionOm: s.descriptionOm ?? '',
        descriptionAm: s.descriptionAm ?? '',
        chaptersCount: s.chaptersCount,
        order: s.order,
        active: true,
        updatedAt: serverTimestamp(),
      });
    }
    for (const l of SAMPLE_LESSONS) {
      batch.set(doc(db, 'lessons', l.id), {
        subjectId: l.subjectId,
        chapterNumber: l.chapterNumber,
        chapterTitle: l.chapterTitle,
        topicTitle: l.topicTitle,
        estimatedMinutes: l.estimatedMinutes,
        titleEn: l.titleEn,
        titleOm: l.titleOm ?? '',
        titleAm: l.titleAm ?? '',
        summaryEn: l.summaryEn,
        summaryOm: l.summaryOm ?? '',
        summaryAm: l.summaryAm ?? '',
        formulas: l.formulas ?? [],
        approvedLanguages: l.approvedLanguages,
        authorId: actorUid,
        published: true,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    // Only create missing questions/resources so immutable createdAt is never overwritten
    const missingQuestions = SAMPLE_QUESTIONS.filter((q) => !existingQIds.has(q.id));
    const missingResources = SAMPLE_RESOURCES.filter((r) => !existingRIds.has(r.id));
    if (missingQuestions.length > 0 || missingResources.length > 0) {
      const batch2 = writeBatch(db);
      for (const q of missingQuestions) {
        batch2.set(doc(db, 'questions', q.id), {
          sharedContentId: q.sharedContentId,
          subjectId: q.subjectId,
          chapter: q.chapter,
          topic: q.topic,
          difficulty: q.difficulty,
          questionType: q.questionType,
          promptEn: q.promptEn,
          promptOm: q.promptOm ?? '',
          promptAm: q.promptAm ?? '',
          optionsEn: q.optionsEn ?? [],
          optionsOm: q.optionsOm ?? [],
          optionsAm: q.optionsAm ?? [],
          correctAnswer: q.correctAnswer,
          explanationEn: q.explanationEn,
          explanationOm: q.explanationOm ?? '',
          explanationAm: q.explanationAm ?? '',
          approvedLanguages: q.approvedLanguages,
          sourceLabel: q.sourceLabel,
          verificationStatus: q.verificationStatus,
          publicationStatus: q.publicationStatus,
          authorId: actorUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const r of missingResources) {
        batch2.set(doc(db, 'resources', r.id), {
          subjectId: r.subjectId,
          chapter: r.chapter,
          category: r.category,
          titleEn: r.titleEn,
          titleOm: r.titleOm ?? '',
          titleAm: r.titleAm ?? '',
          descriptionEn: r.descriptionEn,
          licenseLabel: r.licenseLabel,
          downloadAllowed: r.downloadAllowed,
          verified: true,
          resourceUrl: r.resourceUrl ?? '',
          authorId: actorUid,
          createdAt: serverTimestamp(),
        });
      }
      await batch2.commit();
    }

    await recordAuditLog(
      actorUid,
      'admin',
      'SEED_CURRICULUM',
      'system',
      'initial',
      `Synced ${CORE_SUBJECTS.length} subjects, ${SAMPLE_LESSONS.length} lessons, ${missingQuestions.length} new questions, and ${missingResources.length} new resources.`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'subjects');
  }
}

export async function fetchSubjects(): Promise<Subject[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'subjects'), where('active', '==', true), limit(60)),
    );
    if (snap.empty) return CURRICULUM_SUBJECT_CATALOG;
    const byId = new Map<string, Subject>();
    // Seed defaults for Grades 9-12 so newly added subjects remain visible before admin edits them
    for (const def of CURRICULUM_SUBJECT_CATALOG) {
      byId.set(def.id, def);
    }
    for (const d of snap.docs) {
      const data = d.data() as Omit<Subject, 'id'>;
      const fallback = byId.get(d.id);
      byId.set(d.id, {
        id: d.id,
        ...data,
        grades: data.grades && data.grades.length > 0 ? data.grades : fallback?.grades ?? [12],
        isPilot: data.isPilot ?? fallback?.isPilot,
        isSat: data.isSat ?? fallback?.isSat,
        regionSpecific: data.regionSpecific ?? fallback?.regionSpecific,
        hasStreams: data.hasStreams ?? fallback?.hasStreams,
      });
    }
    return Array.from(byId.values()).sort((a, b) => a.order - b.order);
  } catch {
    return CURRICULUM_SUBJECT_CATALOG;
  }
}

export async function fetchSubjectsForGrade(
  grade: GradeLevel,
  stream: StudyStream,
): Promise<Subject[]> {
  const all = await fetchSubjects();
  return getSubjectsForGradeAndStream(all, grade, stream);
}

export async function saveSubjectConfigAdmin(
  admin: UserProfile,
  subject: Subject,
): Promise<void> {
  const id = sanitizeId(subject.id);
  const path = `subjects/${id}`;
  try {
    const payload: Record<string, unknown> = {
      code: subject.code.slice(0, 32),
      stream: subject.stream,
      titleEn: subject.titleEn.slice(0, 100),
      titleOm: (subject.titleOm ?? '').slice(0, 100),
      titleAm: (subject.titleAm ?? '').slice(0, 100),
      descriptionEn: (subject.descriptionEn ?? '').slice(0, 400),
      descriptionOm: (subject.descriptionOm ?? '').slice(0, 400),
      descriptionAm: (subject.descriptionAm ?? '').slice(0, 400),
      chaptersCount: Math.max(0, Math.min(100, subject.chaptersCount)),
      order: Math.max(0, Math.min(100, subject.order)),
      active: subject.active,
      updatedAt: serverTimestamp(),
    };
    if (subject.grades && subject.grades.length > 0) {
      payload.grades = subject.grades.slice(0, 4);
    }
    if (subject.hasStreams !== undefined) payload.hasStreams = subject.hasStreams;
    if (subject.isPilot !== undefined) payload.isPilot = subject.isPilot;
    if (subject.isSat !== undefined) payload.isSat = subject.isSat;
    if (subject.regionSpecific !== undefined) payload.regionSpecific = subject.regionSpecific;
    if (subject.unitCount !== undefined) {
      payload.unitCount = Math.max(0, Math.min(100, subject.unitCount));
    }
    await setDoc(doc(db, 'subjects', id), payload, { merge: true });
    await recordAuditLog(
      admin.uid,
      admin.role,
      'SAVE_SUBJECT_CONFIG',
      'subject',
      id,
      `Updated subject configuration for ${subject.titleEn}.`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchLessons(includeDrafts = false): Promise<Lesson[]> {
  try {
    const q = includeDrafts
      ? query(collection(db, 'lessons'), limit(120))
      : query(collection(db, 'lessons'), where('published', '==', true), limit(120));
    const snap = await getDocs(q);
    if (snap.empty) return SAMPLE_LESSONS;
    const firestoreLessons = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Lesson, 'id'>),
    }));
    const existingIds = new Set(firestoreLessons.map((l) => l.id));
    return [
      ...firestoreLessons,
      ...SAMPLE_LESSONS.filter((l) => !existingIds.has(l.id)),
    ];
  } catch {
    return SAMPLE_LESSONS;
  }
}

/**
 * On-demand lesson loader per grade.
 * Grades 9-11 return ONLY real uploaded Firestore lessons (never fabricated sample content).
 * Grade 12 preserves legacy lessons without `gradeLevel` and bundled Grade 12 samples.
 */
export async function fetchLessonsByGrade(
  grade: GradeLevel,
  includeDrafts = false,
): Promise<Lesson[]> {
  if (grade === 12) {
    const all = await fetchLessons(includeDrafts);
    return all.filter((l) => (l.gradeLevel ?? 12) === 12);
  }
  try {
    const q = includeDrafts
      ? query(collection(db, 'lessons'), where('gradeLevel', '==', grade), limit(120))
      : query(
          collection(db, 'lessons'),
          where('gradeLevel', '==', grade),
          where('published', '==', true),
          limit(120),
        );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Lesson, 'id'>),
    }));
  } catch {
    return [];
  }
}

export async function fetchLessonsByGradeAndSubject(
  grade: GradeLevel,
  subjectId: string,
  includeDrafts = false,
): Promise<Lesson[]> {
  if (grade === 12) {
    const list = await fetchLessonsByGrade(12, includeDrafts);
    return list.filter((l) => l.subjectId === subjectId);
  }
  try {
    const q = includeDrafts
      ? query(
          collection(db, 'lessons'),
          where('gradeLevel', '==', grade),
          where('subjectId', '==', subjectId),
          limit(60),
        )
      : query(
          collection(db, 'lessons'),
          where('gradeLevel', '==', grade),
          where('subjectId', '==', subjectId),
          where('published', '==', true),
          limit(60),
        );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Lesson, 'id'>),
    }));
  } catch {
    return [];
  }
}

export async function fetchQuestions(isStaff = false): Promise<QuestionItem[]> {
  try {
    const q = isStaff
      ? query(collection(db, 'questions'), limit(300))
      : query(
          collection(db, 'questions'),
          where('publicationStatus', '==', 'published'),
          where('verificationStatus', '==', 'verified'),
          limit(300),
        );
    const snap = await getDocs(q);
    if (snap.empty) return SAMPLE_QUESTIONS;
    const dbItems = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<QuestionItem, 'id'>),
    }));
    const ids = new Set(dbItems.map((i) => i.id));
    return [...dbItems, ...SAMPLE_QUESTIONS.filter((s) => !ids.has(s.id))];
  } catch {
    return SAMPLE_QUESTIONS;
  }
}

/**
 * On-demand question loader per grade.
 * Grades 9-11 return ONLY real uploaded Firestore items (never fabricated sample content).
 * Grade 12 preserves legacy items without `gradeLevel` and bundled Grade 12 samples.
 */
export async function fetchQuestionsByGrade(
  grade: GradeLevel,
  isStaff = false,
): Promise<QuestionItem[]> {
  if (grade === 12) {
    const all = await fetchQuestions(isStaff);
    return all.filter((q) => (q.gradeLevel ?? 12) === 12);
  }
  try {
    const q = isStaff
      ? query(collection(db, 'questions'), where('gradeLevel', '==', grade), limit(200))
      : query(
          collection(db, 'questions'),
          where('gradeLevel', '==', grade),
          where('publicationStatus', '==', 'published'),
          where('verificationStatus', '==', 'verified'),
          limit(200),
        );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<QuestionItem, 'id'>),
    }));
  } catch {
    return [];
  }
}

export async function fetchQuestionsByGradeAndSubject(
  grade: GradeLevel,
  subjectId: string,
  isStaff = false,
): Promise<QuestionItem[]> {
  if (grade === 12) {
    const all = await fetchQuestionsByGrade(12, isStaff);
    return all.filter((q) => q.subjectId === subjectId);
  }
  try {
    const q = isStaff
      ? query(
          collection(db, 'questions'),
          where('gradeLevel', '==', grade),
          where('subjectId', '==', subjectId),
          limit(100),
        )
      : query(
          collection(db, 'questions'),
          where('gradeLevel', '==', grade),
          where('subjectId', '==', subjectId),
          where('publicationStatus', '==', 'published'),
          where('verificationStatus', '==', 'verified'),
          limit(100),
        );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<QuestionItem, 'id'>),
    }));
  } catch {
    return [];
  }
}

export async function fetchResources(): Promise<ResourceItem[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'resources'), where('verified', '==', true), limit(60)),
    );
    if (snap.empty) return SAMPLE_RESOURCES;
    const dbRes = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ResourceItem, 'id'>),
    }));
    const ids = new Set(dbRes.map((r) => r.id));
    return [...dbRes, ...SAMPLE_RESOURCES.filter((s) => !ids.has(s.id))];
  } catch {
    return SAMPLE_RESOURCES;
  }
}

export async function fetchExamAttempts(uid: string): Promise<ExamAttemptRecord[]> {
  const path = 'examAttempts';
  try {
    const snap = await getDocs(
      query(collection(db, path), where('userId', '==', uid), limit(50)),
    );
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ExamAttemptRecord, 'id'>),
      }))
      .sort((a, b) => timestampMillis(b.createdAt) - timestampMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchExamAttemptsByGrade(
  uid: string,
  grade: GradeLevel,
): Promise<ExamAttemptRecord[]> {
  const all = await fetchExamAttempts(uid);
  return all.filter((a) => (a.gradeLevel ?? 12) === grade);
}

export async function saveExamResultToFirestore(
  userProfile: UserProfile,
  result: ExamResultPayload,
): Promise<ExamAttemptRecord> {
  const attemptId = sanitizeId(`att-${result.sessionId}`);
  const path = `examAttempts/${attemptId}`;
  try {
    const record: Omit<ExamAttemptRecord, 'id'> = {
      userId: userProfile.uid,
      examId: result.examId,
      examTitle: result.examTitle.slice(0, 160),
      subjectId: result.subjectId.slice(0, 64),
      gradeLevel: userProfile.gradeLevel ?? 12,
      mode: result.mode,
      language: result.language,
      markingScheme: result.markingScheme,
      status: 'submitted',
      questionCount: result.questionCount,
      answeredCount: result.answeredCount,
      correctCount: result.correctCount,
      incorrectCount: result.incorrectCount,
      unansweredCount: result.unansweredCount,
      rawScore: result.rawScore,
      scorePercent: result.scorePercent,
      durationSeconds: result.durationSeconds,
      timeSpentSeconds: result.timeSpentSeconds,
      topicSummary: result.topicSummary.slice(0, 20),
    };

    // Idempotency guard: submitted exam attempts are locked against update by security rules
    const existingAttempt = await getDoc(doc(db, 'examAttempts', attemptId));
    if (existingAttempt.exists()) {
      return { id: attemptId, ...(existingAttempt.data() as Omit<ExamAttemptRecord, 'id'>) };
    }

    const earnedPoints = Math.max(10, Math.round(result.scorePercent * 0.5) + result.correctCount * 10);
    const today = new Date().toISOString().slice(0, 10);
    const nextStreak =
      userProfile.lastStudyDate === today ? userProfile.streak : userProfile.streak + 1;
    const nextPoints = Math.min(1000000, userProfile.points + earnedPoints);
    const nextExams = Math.min(100000, userProfile.examsCompleted + 1);

    // Atomic batch write across attempt, profile stats, public leaderboard, and notification
    const batch = writeBatch(db);
    batch.set(doc(db, 'examAttempts', attemptId), {
      ...record,
      submittedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', userProfile.uid), {
      points: nextPoints,
      streak: nextStreak,
      examsCompleted: nextExams,
      lastStudyDate: today,
      lastAttemptId: attemptId,
      updatedAt: serverTimestamp(),
    });
    batch.set(
      doc(db, 'leaderboards', userProfile.uid),
      {
        userId: userProfile.uid,
        displayName: userProfile.displayName.slice(0, 80),
        stream: userProfile.stream,
        points: nextPoints,
        streak: nextStreak,
        examsCompleted: nextExams,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
    const notifId = sanitizeId(`res-${attemptId}`);
    batch.set(doc(db, 'notifications', notifId), {
      userId: userProfile.uid,
      category: 'result',
      title: `Result ready: ${result.examTitle}`.slice(0, 160),
      body: `Scored ${result.scorePercent}% (${result.correctCount}/${result.questionCount} correct) and earned +${earnedPoints} points.`,
      read: false,
      createdAt: serverTimestamp(),
    });
    await batch.commit();

    return { id: attemptId, ...record };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchStudyPlans(uid: string): Promise<StudyPlanItem[]> {
  const path = 'studyPlans';
  try {
    const snap = await getDocs(
      query(collection(db, path), where('userId', '==', uid), limit(60)),
    );
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<StudyPlanItem, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createStudyPlanItem(
  uid: string,
  item: Omit<StudyPlanItem, 'id' | 'userId'>,
): Promise<StudyPlanItem> {
  const id = sanitizeId(`plan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  const path = `studyPlans/${id}`;
  try {
    await setDoc(doc(db, 'studyPlans', id), {
      userId: uid,
      subjectId: item.subjectId.slice(0, 64),
      title: item.title.slice(0, 160),
      notes: (item.notes || '').slice(0, 500),
      targetDate: item.targetDate.slice(0, 32),
      durationMinutes: Math.max(5, Math.min(600, item.durationMinutes)),
      priority: item.priority,
      completed: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id, userId: uid, ...item, completed: false };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleStudyPlanItem(id: string, completed: boolean): Promise<void> {
  const path = `studyPlans/${id}`;
  try {
    await updateDoc(doc(db, 'studyPlans', id), {
      completed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStudyPlanItem(id: string): Promise<void> {
  const path = `studyPlans/${id}`;
  try {
    await deleteDoc(doc(db, 'studyPlans', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchBookmarks(uid: string): Promise<BookmarkItem[]> {
  const path = 'bookmarks';
  try {
    const snap = await getDocs(
      query(collection(db, path), where('userId', '==', uid), limit(100)),
    );
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<BookmarkItem, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function toggleBookmark(
  uid: string,
  targetId: string,
  targetType: 'question' | 'lesson' | 'resource',
  subjectId: string,
  title: string,
  existingId?: string,
): Promise<BookmarkItem | null> {
  if (existingId) {
    try {
      await deleteDoc(doc(db, 'bookmarks', existingId));
      return null;
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `bookmarks/${existingId}`);
    }
  }
  const id = sanitizeId(`bm-${uid.slice(0, 12)}-${targetId.slice(0, 48)}`);
  try {
    const item: BookmarkItem = {
      id,
      userId: uid,
      targetId: targetId.slice(0, 128),
      targetType,
      subjectId: subjectId.slice(0, 64),
      title: title.slice(0, 200),
    };
    await setDoc(doc(db, 'bookmarks', id), {
      userId: item.userId,
      targetId: item.targetId,
      targetType: item.targetType,
      subjectId: item.subjectId,
      title: item.title,
      createdAt: serverTimestamp(),
    });
    return item;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `bookmarks/${id}`);
  }
}

export async function fetchLessonProgress(uid: string): Promise<LessonProgressEntry[]> {
  const path = 'lessonProgress';
  try {
    const snap = await getDocs(
      query(collection(db, path), where('userId', '==', uid), limit(120)),
    );
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<LessonProgressEntry, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchLessonProgressByGrade(
  uid: string,
  grade: GradeLevel,
): Promise<LessonProgressEntry[]> {
  const all = await fetchLessonProgress(uid);
  return all.filter((p) => (p.gradeLevel ?? 12) === grade);
}

export async function setLessonCompleted(
  uid: string,
  lessonId: string,
  subjectId: string,
  completed: boolean,
  gradeLevel?: GradeLevel,
): Promise<void> {
  const id = sanitizeId(`lp-${uid.slice(0, 16)}-${lessonId.slice(0, 48)}`);
  const path = `lessonProgress/${id}`;
  try {
    const payload: Record<string, unknown> = {
      userId: uid,
      lessonId: lessonId.slice(0, 128),
      subjectId: subjectId.slice(0, 64),
      completed,
      updatedAt: serverTimestamp(),
    };
    if (gradeLevel !== undefined) {
      payload.gradeLevel = gradeLevel;
    }
    await setDoc(doc(db, 'lessonProgress', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchNotifications(uid: string): Promise<NotificationItem[]> {
  const path = 'notifications';
  try {
    const snap = await getDocs(
      query(collection(db, path), where('userId', '==', uid), limit(30)),
    );
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<NotificationItem, 'id'>),
      }))
      .sort((a, b) => timestampMillis(b.createdAt) - timestampMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function markNotificationRead(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', id), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${id}`);
  }
}

export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'leaderboards'), where('points', '>=', 0), limit(25)),
    );
    return snap.docs
      .map((d) => d.data() as LeaderboardEntry)
      .sort((a, b) => b.points - a.points);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'leaderboards');
  }
}

export async function createQuestionItem(
  actor: UserProfile,
  payload: Omit<QuestionItem, 'id' | 'authorId'>,
): Promise<QuestionItem> {
  const id = sanitizeId(`q-${payload.subjectId}-${Date.now()}`);
  const path = `questions/${id}`;
  try {
    const verificationStatus =
      actor.role === 'admin' ? payload.verificationStatus : 'pending';
    const record: Omit<QuestionItem, 'id'> = {
      ...payload,
      authorId: actor.uid,
      verificationStatus,
      sourceLabel: payload.sourceLabel.slice(0, 120),
    };
    await setDoc(doc(db, 'questions', id), {
      ...record,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog(
      actor.uid,
      actor.role,
      'CREATE_QUESTION',
      'question',
      id,
      `Added ${payload.subjectId} question (${payload.sharedContentId}).`,
    );
    return { id, ...record };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function bulkUploadQuestionsToFirestore(
  actor: UserProfile,
  items: Omit<QuestionItem, 'id' | 'authorId'>[],
): Promise<{ uploadedCount: number; ids: string[] }> {
  if (actor.role !== 'admin' && actor.role !== 'teacher') {
    throw new Error('Only administrators or teachers can upload question packs.');
  }
  const uploadedIds: string[] = [];
  const CHUNK_SIZE = 350;
  try {
    for (let i = 0; i < items.length; i += CHUNK_SIZE) {
      const chunk = items.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (let j = 0; j < chunk.length; j += 1) {
        const item = chunk[j];
        const baseId = item.sharedContentId
          ? `q-${item.sharedContentId.toLowerCase()}`
          : `q-${item.subjectId}-${Date.now()}-${i + j}`;
        const id = sanitizeId(baseId);
        const docRef = doc(db, 'questions', id);
        // Only write keys explicitly permitted by firestore.rules hasOnly(...)
        batch.set(docRef, {
          sharedContentId: item.sharedContentId.slice(0, 80),
          subjectId: item.subjectId.slice(0, 64),
          chapter: item.chapter.slice(0, 120),
          topic: item.topic.slice(0, 120),
          difficulty: item.difficulty,
          questionType: item.questionType,
          promptEn: item.promptEn.slice(0, 1500),
          promptOm: (item.promptOm ?? '').slice(0, 1500),
          promptAm: (item.promptAm ?? '').slice(0, 1500),
          optionsEn: (item.optionsEn ?? []).slice(0, 6),
          optionsOm: (item.optionsOm ?? []).slice(0, 6),
          optionsAm: (item.optionsAm ?? []).slice(0, 6),
          correctAnswer: item.correctAnswer.slice(0, 120),
          explanationEn: item.explanationEn.slice(0, 1500),
          explanationOm: (item.explanationOm ?? '').slice(0, 1500),
          explanationAm: (item.explanationAm ?? '').slice(0, 1500),
          approvedLanguages: item.approvedLanguages.slice(0, 3),
          sourceLabel: item.sourceLabel.slice(0, 120),
          verificationStatus: actor.role === 'admin' ? item.verificationStatus : 'pending',
          publicationStatus: item.publicationStatus,
          authorId: actor.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        uploadedIds.push(id);
      }
      await batch.commit();
    }

    await recordAuditLog(
      actor.uid,
      actor.role,
      'BULK_UPLOAD_QUESTIONS',
      'question',
      `pack-${Date.now()}`,
      `Uploaded ${uploadedIds.length} question(s) via JSON pack uploader.`,
    );
    return { uploadedCount: uploadedIds.length, ids: uploadedIds };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'questions');
  }
}

export async function createTeacherClass(
  actor: UserProfile,
  payload: Omit<TeacherClass, 'id' | 'teacherId' | 'createdAtMs' | 'updatedAtMs'>,
): Promise<TeacherClass> {
  const now = Date.now();
  const id = sanitizeId(`class-${actor.uid.slice(0, 12)}-${now}`);
  const record: TeacherClass = { id, teacherId: actor.uid, ...payload, createdAtMs: now, updatedAtMs: now };
  const codeBuffer = new Uint32Array(1);
  crypto.getRandomValues(codeBuffer);
  const joinCode = String(10000000 + (codeBuffer[0] % 90000000));
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'classes', id), { ...record, joinCode });
    batch.set(doc(db, 'classInvites', joinCode), { classId: id, teacherId: actor.uid, active: true, createdAtMs: now });
    await batch.commit();
    await recordAuditLog(actor.uid, actor.role, 'CREATE_CLASS', 'class', id, `Created class: ${payload.title}.`);
    return { ...record, joinCode } as TeacherClass;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `classes/${id}`);
  }
}

export async function fetchTeacherClasses(teacherId: string): Promise<TeacherClass[]> {
  try {
    const snap = await getDocs(query(collection(db, 'classes'), where('teacherId', '==', teacherId), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TeacherClass, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'classes');
  }
}

export async function createClassAssignment(
  actor: UserProfile,
  payload: Omit<ClassAssignment, 'id' | 'teacherId' | 'createdAtMs'>,
): Promise<ClassAssignment> {
  const now = Date.now();
  const id = sanitizeId(`assignment-${payload.classId.slice(0, 20)}-${now}`);
  const record: ClassAssignment = { id, teacherId: actor.uid, ...payload, createdAtMs: now };
  try {
    await setDoc(doc(db, 'assignments', id), record);
    await recordAuditLog(actor.uid, actor.role, 'CREATE_ASSIGNMENT', 'assignment', id, `Created assignment: ${payload.title}.`);
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `assignments/${id}`);
  }
}

export async function fetchTeacherAssignments(teacherId: string): Promise<ClassAssignment[]> {
  try {
    const snap = await getDocs(query(collection(db, 'assignments'), where('teacherId', '==', teacherId), limit(200)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClassAssignment, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'assignments');
  }
}

export async function joinClassWithCode(student: UserProfile, rawCode: string): Promise<ClassEnrollment> {
  const joinCode = rawCode.trim();
  if (student.role !== 'student' || !isValidClassJoinCode(joinCode)) throw new Error('Enter a valid 8-digit class code.');
  const inviteSnap = await getDoc(doc(db, 'classInvites', joinCode));
  if (!inviteSnap.exists() || inviteSnap.data().active !== true) throw new Error('This class code is invalid or inactive.');
  const invite = inviteSnap.data(); const id = sanitizeId(`${invite.classId}_${student.uid}`);
  const record: ClassEnrollment = { id, classId: invite.classId, studentId: student.uid, teacherId: invite.teacherId, joinCode, joinedAtMs: Date.now() };
  const existing = await getDoc(doc(db, 'enrollments', id));
  if (existing.exists()) return { id: existing.id, ...(existing.data() as Omit<ClassEnrollment, 'id'>) };
  await setDoc(doc(db, 'enrollments', id), record); return record;
}
export async function fetchStudentEnrollments(studentId: string): Promise<ClassEnrollment[]> {
  const snap = await getDocs(query(collection(db, 'enrollments'), where('studentId', '==', studentId), limit(100)));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClassEnrollment, 'id'>) }));
}
export async function fetchEnrolledClassAssignments(classIds: string[]): Promise<ClassAssignment[]> {
  const groups = await Promise.all([...new Set(classIds)].slice(0, 30).map(async (classId) => {
    const snap = await getDocs(query(collection(db, 'assignments'), where('classId', '==', classId), where('published', '==', true), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClassAssignment, 'id'>) }));
  })); return groups.flat().sort((a, b) => b.createdAtMs - a.createdAtMs);
}
export async function fetchStudentSubmissions(studentId: string): Promise<AssignmentSubmission[]> {
  const snap = await getDocs(query(collection(db, 'assignmentSubmissions'), where('studentId', '==', studentId), limit(200)));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AssignmentSubmission, 'id'>) }));
}
export async function submitClassAssignment(student: UserProfile, assignment: ClassAssignment, responseText: string): Promise<AssignmentSubmission> {
  if (student.role !== 'student') throw new Error('Only students can submit class assignments.');
  const response = validateAssignmentResponse(responseText);
  const id = sanitizeId(`${assignment.id}_${student.uid}`); const old = await getDoc(doc(db, 'assignmentSubmissions', id));
  if (old.exists() && old.data().status === 'graded') throw new Error('A graded submission is locked.');
  const record: AssignmentSubmission = { id, assignmentId: assignment.id, classId: assignment.classId, teacherId: assignment.teacherId, studentId: student.uid, responseText: response, submittedAtMs: Date.now(), status: 'submitted' };
  await setDoc(doc(db, 'assignmentSubmissions', id), record); return record;
}
export async function fetchTeacherEnrollments(teacherId: string): Promise<ClassEnrollment[]> {
  const snap = await getDocs(query(collection(db, 'enrollments'), where('teacherId', '==', teacherId), limit(500)));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClassEnrollment, 'id'>) }));
}

export async function fetchTeacherSubmissions(teacherId: string): Promise<AssignmentSubmission[]> {
  const snap = await getDocs(query(collection(db, 'assignmentSubmissions'), where('teacherId', '==', teacherId), limit(200)));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AssignmentSubmission, 'id'>) }));
}

export async function gradeAssignmentSubmission(actor: UserProfile, submissionId: string, grade: number, feedback: string): Promise<void> {
  if (!['teacher', 'admin'].includes(actor.role)) throw new Error('Only teachers can grade submissions.');
  const validated = validateAssignmentGrade(grade, feedback);
  await updateDoc(doc(db, 'assignmentSubmissions', submissionId), { status: 'graded', ...validated, gradedAtMs: Date.now() });
}

export async function createLessonItem(
  actor: UserProfile,
  payload: Omit<Lesson, 'id' | 'authorId'>,
): Promise<Lesson> {
  const id = sanitizeId(`les-${payload.subjectId}-${Date.now()}`);
  const path = `lessons/${id}`;
  try {
    const record: Omit<Lesson, 'id'> = { ...payload, authorId: actor.uid };
    await setDoc(doc(db, 'lessons', id), {
      ...record,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog(
      actor.uid,
      actor.role,
      'CREATE_LESSON',
      'lesson',
      id,
      `Added ${payload.subjectId} lesson: ${payload.titleEn}.`,
    );
    return { id, ...record };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateQuestionStatus(
  actor: UserProfile,
  questionId: string,
  verificationStatus: 'pending' | 'verified' | 'rejected',
  publicationStatus: 'draft' | 'published',
): Promise<void> {
  const path = `questions/${questionId}`;
  try {
    await updateDoc(doc(db, 'questions', questionId), {
      verificationStatus,
      publicationStatus,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog(
      actor.uid,
      actor.role,
      'REVIEW_QUESTION',
      'question',
      questionId,
      `Set verification=${verificationStatus}, publication=${publicationStatus}.`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAllUsersAdmin(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(50)));
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function updateUserRoleAdmin(
  admin: UserProfile,
  targetUid: string,
  role: UserRole,
): Promise<void> {
  try {
    const targetRef = doc(db, 'users', targetUid);
    const targetSnap = await getDoc(targetRef);
    if (!targetSnap.exists()) {
      throw new Error('Cannot update the role of a user that does not exist.');
    }

    const targetProfile = targetSnap.data() as UserProfile;
    if (isBootstrapAdmin(targetProfile.email) && role !== 'admin') {
      throw new Error('The bootstrap administrator cannot be demoted from this screen.');
    }

    // Keep the user role and the Firestore admin authorization marker in sync atomically.
    const batch = writeBatch(db);
    batch.update(targetRef, {
      role,
      updatedAt: serverTimestamp(),
    });
    const adminRef = doc(db, 'admins', targetUid);
    if (role === 'admin') {
      batch.set(adminRef, {
        uid: targetUid,
        grantedBy: admin.uid,
        grantedAt: serverTimestamp(),
      });
    } else {
      batch.delete(adminRef);
    }
    await batch.commit();

    await recordAuditLog(
      admin.uid,
      admin.role,
      'UPDATE_ROLE',
      'user',
      targetUid,
      `Changed user role to ${role}.`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function fetchAuditLogs(): Promise<AuditLogEntry[]> {
  try {
    const snap = await getDocs(query(collection(db, 'auditLogs'), limit(40)));
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AuditLogEntry, 'id'>),
      }))
      .sort((a, b) => timestampMillis(b.createdAt) - timestampMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'auditLogs');
  }
}

export async function recordAuditLog(
  actorUid: string,
  actorRole: UserRole,
  action: string,
  targetType: string,
  targetId: string,
  summary: string,
): Promise<void> {
  const id = sanitizeId(`log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      actorUid: actorUid.slice(0, 128),
      actorRole,
      action: action.slice(0, 100),
      targetType: targetType.slice(0, 64),
      targetId: targetId.slice(0, 128),
      summary: summary.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Audit log write skipped:', err);
  }
}
