import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidClassJoinCode, normalizeClassJoinCode, validateAssignmentGrade, validateAssignmentResponse } from './classroom.ts';

test('class join codes normalize to eight digits', () => {
  assert.equal(normalizeClassJoinCode('12-34 56 78'), '12345678');
  assert.equal(normalizeClassJoinCode('123456789'), '12345678');
  assert.equal(isValidClassJoinCode('12345678'), true);
  assert.equal(isValidClassJoinCode('1234567'), false);
  assert.equal(isValidClassJoinCode('1234abcd'), false);
});

test('assignment response is trimmed and bounded', () => {
  assert.equal(validateAssignmentResponse('  My answer  '), 'My answer');
  assert.throws(() => validateAssignmentResponse(' '), /between 2 and 5,000/);
  assert.throws(() => validateAssignmentResponse('x'.repeat(5001)), /between 2 and 5,000/);
});

test('teacher grade and feedback are bounded', () => {
  assert.deepEqual(validateAssignmentGrade(87.5, '  Good work  '), { grade: 87.5, feedback: 'Good work' });
  assert.throws(() => validateAssignmentGrade(-1, ''), /score from 0 to 100/);
  assert.throws(() => validateAssignmentGrade(101, ''), /score from 0 to 100/);
  assert.throws(() => validateAssignmentGrade(50, 'x'.repeat(2001)), /2,000 characters/);
});
