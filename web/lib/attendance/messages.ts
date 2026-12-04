// Guide Appendix A. Learner-facing scan messages (Fig 38) and teacher-facing RPC messages.

export const SCAN_MESSAGES: Record<string, string> = {
  NOT_SIGNED_IN: 'Please sign in first.',
  NOT_A_LEARNER: 'Only learner accounts can scan class codes.',
  PASSWORD_CHANGE_REQUIRED: 'Set your own password first: sign in again and follow the steps.',
  CODE_INVALID: 'This is not a valid MyPNHS class code.',
  CODE_EXPIRED: "This code has expired. Scan the code on your teacher's screen again.",
  SESSION_NOT_OPEN: 'This class session is not open (not started yet or already closed).',
  NOT_ON_CLASS_LIST: "You are not on this class's list.",
  ALREADY_RECORDED: 'Your attendance for this session is already recorded.',
  LOCATION_UNAVAILABLE: 'Turn on location and allow MyPNHS to use it, then scan again.',
  LOCATION_IMPRECISE: 'Your location is not precise enough. Move near a window or ask your teacher to record you.',
  TOO_FAR: 'You seem to be outside the classroom. Ask your teacher if you are inside.',
  ROOM_LOCATION_NOT_SET: "This room's location is not set yet. Your teacher can record you manually.",
  BAD_REQUEST: 'Something went wrong reading the code. Scan again.',
};

export const SCAN_FOOTER = 'Still not working? Tell your subject teacher. They can record you manually.';

export const TEACHER_MESSAGES: Record<string, string> = {
  OK: 'Done.',
  SESSION_NOT_FOUND: 'Class session not found.',
  NOT_YOUR_CLASS: 'This is not your class.',
  OUTSIDE_SESSION_WINDOW: 'You can open a class from 15 minutes before it starts until it ends.',
  SESSION_NOT_OPENABLE: 'This class can no longer be opened.',
  SESSION_NOT_OPEN: 'The class session is not open.',
  NOT_ON_CLASS_LIST: 'That learner is not on this class list.',
  ALREADY_RECORDED: 'That learner already has a record for this class.',
  REASON_REQUIRED: 'Give a reason for the manual entry.',
  INVALID_STATUS: 'That status cannot be entered here. Cut class is confirmed when you close the class.',
  INVALID_ENGAGEMENT: 'Engagement must be 1, 2 or 3 for learners who attended.',
  RECORD_NOT_FOUND: 'Attendance record not found.',
  NOT_ALLOWED: 'Only the subject teacher or the class adviser can change this record.',
  ADVISER_CAN_ONLY_EXCUSE: 'As adviser you can only excuse: Absent → Excused, or mark a late arrival / early dismissal as excused.',
  NOTHING_TO_CONFIRM: 'There is nothing to confirm for this class.',
};

export function teacherMessage(code: string | undefined): string {
  return (code && TEACHER_MESSAGES[code]) || `Unexpected error${code ? ` (${code})` : ''}.`;
}

export const STATUS_LABELS = {
  present: 'Present',
  late: 'Late',
  absent: 'Absent',
  excused: 'Excused',
  cut_class: 'Cut class',
  early_dismissal: 'Early dismissal',
} as const;
export type AttendanceStatus = keyof typeof STATUS_LABELS;

export const STATUS_STYLES: Record<AttendanceStatus, string> = {
  present: 'bg-green-100 text-green-800',
  late: 'bg-accent-soft text-[#6b5310]',
  absent: 'bg-red-100 text-red-800',
  excused: 'bg-sky-100 text-sky-800',
  cut_class: 'bg-red-100 text-red-800',
  early_dismissal: 'bg-lavender text-brand',
};
