export function normalizeClassJoinCode(value: string): string {
  return value.replace(/\\D/g, '').slice(0, 8);
}

export function isValidClassJoinCode(value: string): boolean {
  return /^\\d{8}$/.test(value);
}

export function validateAssignmentResponse(value: string): string {
  const response = value.trim();
  if (response.length < 2 || response.length > 5000) {
    throw new Error('Write an answer between 2 and 5,000 characters.');
  }
  return response;
}

export function validateAssignmentGrade(grade: number, feedback: string): { grade: number; feedback: string } {
  const cleanFeedback = feedback.trim();
  if (!Number.isFinite(grade) || grade < 0 || grade > 100 || cleanFeedback.length > 2000) {
    throw new Error('Enter a score from 0 to 100 and feedback up to 2,000 characters.');
  }
  return { grade, feedback: cleanFeedback };
}
