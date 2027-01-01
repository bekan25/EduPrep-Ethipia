import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  initializeTestEnvironment,
  type RulesTestEnvironment,
  assertFails,
  assertSucceeds,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';

const projectId = 'demo-eduprep';
let env: RulesTestEnvironment;

function authenticatedDb(user: { uid: string; email: string; email_verified: boolean }) {
  const { uid, email, email_verified } = user;
  return env.authenticatedContext(uid, { email, email_verified }).firestore();
}

const teacher = { uid: 'teacher-1', email: 'teacher@example.test', email_verified: true };
const otherTeacher = { uid: 'teacher-2', email: 'other@example.test', email_verified: true };
const student = { uid: 'student-1', email: 'student@example.test', email_verified: true };
const otherStudent = { uid: 'student-2', email: 'other-student@example.test', email_verified: true };
const newStudent = { uid: 'student-3', email: 'new-student@example.test', email_verified: true };
const admin = { uid: 'admin-1', email: 'derejesolomon363@gmail.com', email_verified: true };

async function seed() {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'users/teacher-1'), { role: 'teacher' });
    await setDoc(doc(db, 'users/teacher-2'), { role: 'teacher' });
    await setDoc(doc(db, 'users/student-1'), { role: 'student' });
    await setDoc(doc(db, 'users/student-2'), { role: 'student' });
    await setDoc(doc(db, 'users/student-3'), { role: 'student' });
    await setDoc(doc(db, 'questions/question-1'), { publicationStatus: 'published', verificationStatus: 'verified' });
    await setDoc(doc(db, 'classes/class-1'), {
      id: 'class-1', teacherId: 'teacher-1', title: 'Grade 12 Biology',
      gradeLevel: 12, stream: 'natural', subjectId: 'biology',
      createdAtMs: 100, updatedAtMs: 100, joinCode: '12345678',
    });
    await setDoc(doc(db, 'enrollments/class-1_student-1'), {
      id: 'class-1_student-1', classId: 'class-1', studentId: 'student-1',
      teacherId: 'teacher-1', joinCode: '12345678', joinedAtMs: 100,
    });
    await setDoc(doc(db, 'enrollments/class-1_student-3'), {
      id: 'class-1_student-3', classId: 'class-1', studentId: 'student-3',
      teacherId: 'teacher-1', joinCode: '12345678', joinedAtMs: 100,
    });
    await setDoc(doc(db, 'assignments/assignment-1'), {
      id: 'assignment-1', classId: 'class-1', teacherId: 'teacher-1',
      title: 'Cell biology', instructions: 'Explain cell structure.',
      dueAtMs: 0, createdAtMs: 100, published: true,
    });
    await setDoc(doc(db, 'assignments/draft-1'), {
      id: 'draft-1', classId: 'class-1', teacherId: 'teacher-1',
      title: 'Draft work', instructions: 'Not published.',
      dueAtMs: 0, createdAtMs: 100, published: false,
    });
    await setDoc(doc(db, 'assignmentSubmissions/assignment-1_student-1'), {
      id: 'assignment-1_student-1', assignmentId: 'assignment-1',
      classId: 'class-1', teacherId: 'teacher-1', studentId: 'student-1',
      responseText: 'A cell is the basic unit of life.', submittedAtMs: 200,
      status: 'submitted',
    });
  });
}

before(async () => {
  env = await initializeTestEnvironment({
    projectId,
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});

after(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await seed();
});

test('only a verified teacher can create a class owned by themselves', async () => {
  const teacherDb = authenticatedDb(teacher);
  await assertSucceeds(setDoc(doc(teacherDb, 'classes/class-new'), {
    id: 'class-new', teacherId: teacher.uid, title: 'Grade 10 Physics',
    gradeLevel: 10, stream: 'natural', subjectId: 'physics',
    createdAtMs: 300, updatedAtMs: 300, joinCode: '87654321',
  }));

  const studentDb = authenticatedDb(student);
  await assertFails(setDoc(doc(studentDb, 'classes/student-class'), {
    id: 'student-class', teacherId: student.uid, title: 'Invalid class',
    gradeLevel: 10, stream: 'natural', subjectId: 'physics',
    createdAtMs: 300, updatedAtMs: 300, joinCode: '87654321',
  }));

  const forgedDb = authenticatedDb(otherTeacher);
  await assertFails(setDoc(doc(forgedDb, 'classes/forged-class'), {
    id: 'forged-class', teacherId: teacher.uid, title: 'Forged owner',
    gradeLevel: 10, stream: 'natural', subjectId: 'physics',
    createdAtMs: 300, updatedAtMs: 300, joinCode: '87654321',
  }));
});

test('published assignments are visible only to enrolled students and class owner', async () => {
  const enrolledDb = authenticatedDb(student);
  const outsiderDb = authenticatedDb(otherStudent);
  const ownerDb = authenticatedDb(teacher);

  await assertSucceeds(getDoc(doc(enrolledDb, 'assignments/assignment-1')));
  await assertFails(getDoc(doc(outsiderDb, 'assignments/assignment-1')));
  await assertSucceeds(getDoc(doc(ownerDb, 'assignments/assignment-1')));
  await assertFails(getDoc(doc(enrolledDb, 'assignments/draft-1')));
});

test('students can submit only for themselves and their enrolled class', async () => {
  const studentDb = authenticatedDb(newStudent);
  await assertSucceeds(setDoc(doc(studentDb, 'assignmentSubmissions/assignment-1_student-3'), {
    id: 'assignment-1_student-3', assignmentId: 'assignment-1',
    classId: 'class-1', teacherId: 'teacher-1', studentId: 'student-3',
    responseText: 'A new enrolled student response.', submittedAtMs: 250,
    status: 'submitted',
  }));

  const outsiderDb = authenticatedDb(otherStudent);
  await assertFails(setDoc(doc(outsiderDb, 'assignmentSubmissions/assignment-1_student-2'), {
    id: 'assignment-1_student-2', assignmentId: 'assignment-1',
    classId: 'class-1', teacherId: 'teacher-1', studentId: 'student-2',
    responseText: 'I am not enrolled.', submittedAtMs: 250, status: 'submitted',
  }));
});

test('submission visibility is private to the student, owning teacher, and admin', async () => {
  const studentDb = authenticatedDb(student);
  const ownerDb = authenticatedDb(teacher);
  const otherTeacherDb = authenticatedDb(otherTeacher);
  const otherStudentDb = authenticatedDb(otherStudent);
  const adminDb = authenticatedDb(admin);

  await assertSucceeds(getDoc(doc(studentDb, 'assignmentSubmissions/assignment-1_student-1')));
  await assertSucceeds(getDoc(doc(ownerDb, 'assignmentSubmissions/assignment-1_student-1')));
  await assertSucceeds(getDoc(doc(adminDb, 'assignmentSubmissions/assignment-1_student-1')));
  await assertFails(getDoc(doc(otherTeacherDb, 'assignmentSubmissions/assignment-1_student-1')));
  await assertFails(getDoc(doc(otherStudentDb, 'assignmentSubmissions/assignment-1_student-1')));
});

test('only the owning teacher can grade, and a graded submission is locked', async () => {
  const otherTeacherDb = authenticatedDb(otherTeacher);
  const ownerDb = authenticatedDb(teacher);
  const studentDb = authenticatedDb(student);
  const submissionRef = doc(ownerDb, 'assignmentSubmissions/assignment-1_student-1');

  await assertFails(updateDoc(doc(otherTeacherDb, 'assignmentSubmissions/assignment-1_student-1'), {
    status: 'graded', grade: 90, feedback: 'Good work.', gradedAtMs: 300,
  }));
  await assertSucceeds(updateDoc(submissionRef, {
    status: 'graded', grade: 90, feedback: 'Good work.', gradedAtMs: 300,
  }));
  await assertFails(updateDoc(doc(studentDb, 'assignmentSubmissions/assignment-1_student-1'), {
    responseText: 'Changed after grading.', submittedAtMs: 400,
  }));
});


test('students cannot read answer-bearing question documents directly; staff can', async () => {
  const studentDb = authenticatedDb(student);
  const teacherDb = authenticatedDb(teacher);
  const adminDb = authenticatedDb(admin);
  await assertFails(getDoc(doc(studentDb, 'questions/question-1')));
  await assertSucceeds(getDoc(doc(teacherDb, 'questions/question-1')));
  await assertSucceeds(getDoc(doc(adminDb, 'questions/question-1')));
});
