export type Decision = 'approved' | 'declined';

export type SchoolNotice = {
  notice_code: string;
  title: string;
  details: string;
  event_date: string;
  reply_by: string;
  published_at: string;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  class_name: string;
};

export type GuardianNotice = SchoolNotice & {
  student_code: string;
  learner: string;
  decision: Decision | null;
};

export type GuardianInbox = {
  mode: 'guardian';
  today: string;
  can_reply: boolean;
  notices: GuardianNotice[];
};

export const schoolInboxPath = '/dashboard/school-inbox';

export function guardianNoticeId(notice: GuardianNotice) {
  return `slip-${notice.notice_code}-${notice.student_code}`;
}

export function canAnswerNotice(inbox: GuardianInbox, notice: GuardianNotice) {
  return !notice.cancelled_at && inbox.can_reply && notice.decision === null && notice.reply_by >= inbox.today;
}

const schoolDate = new Intl.DateTimeFormat('en-ZA', { dateStyle: 'medium', timeZone: 'UTC' });
export function schoolDateLabel(date: string) {
  return schoolDate.format(new Date(date + 'T00:00:00Z'));
}

