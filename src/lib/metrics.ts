import type { BehaviourEvent, ScreenLog, StudySession, Task } from '../types';
import { getTodayKey, isOverdue } from './date';

export interface AccountabilityBreakdown {
  hasData: boolean;
  overall: number;
  tasksCompleted: number;
  deadlinesRespected: number;
  studyTarget: number;
  focusConsistency: number;
  recoveryRate: number;
  verifiedEvidenceCount: number;
  todayStudyMinutes: number;
  todayProductiveScreenMinutes: number;
  todayDistractionScreenMinutes: number;
}

const PRODUCTIVE_CATEGORIES = new Set(['Academic', 'Coding', 'Career']);
const DISTRACTING_CATEGORIES = new Set(['Social Media', 'Gaming', 'Entertainment']);

export function isProductiveCategory(cat: string): boolean {
  return PRODUCTIVE_CATEGORIES.has(cat);
}

export function isDistractingCategory(cat: string): boolean {
  return DISTRACTING_CATEGORIES.has(cat);
}

export function computeAccountability(
  tasks: Task[],
  sessions: StudySession[],
  screenLogs: ScreenLog[],
  events: BehaviourEvent[],
  dailyStudyTargetMinutes: number
): AccountabilityBreakdown {
  const today = getTodayKey();
  const todaySessions = sessions.filter((s) => s.date === today);
  const todayStudyMinutes = todaySessions.reduce((acc, s) => acc + (s.durationMinutes || 0), 0);

  const todayLogs = screenLogs.filter((l) => l.date === today);
  const todayProductiveScreenMinutes = todayLogs
    .filter((l) => isProductiveCategory(l.category))
    .reduce((acc, l) => acc + l.minutes, 0);
  const todayDistractionScreenMinutes = todayLogs
    .filter((l) => isDistractingCategory(l.category))
    .reduce((acc, l) => acc + l.minutes, 0);

  const hasData = tasks.length > 0 || sessions.length > 0 || events.length > 0;
  if (!hasData) {
    return {
      hasData: false,
      overall: 0,
      tasksCompleted: 0,
      deadlinesRespected: 0,
      studyTarget: 0,
      focusConsistency: 0,
      recoveryRate: 0,
      verifiedEvidenceCount: 0,
      todayStudyMinutes,
      todayProductiveScreenMinutes,
      todayDistractionScreenMinutes,
    };
  }

  const completedTasks = tasks.filter((t) => t.status === 'Completed');
  const verifiedEvidenceCount = completedTasks.filter(
    (t) => t.evidence?.aiVerdict === 'Verified'
  ).length;
  const tasksCompleted =
    tasks.length > 0 ? Math.round((completedTasks.length / tasks.length) * 100) : 0;

  const datedTasks = tasks.filter((t) => Boolean(t.dueDate));
  const overdueTasks = datedTasks.filter((t) => isOverdue(t.dueDate, t.status));
  const deadlinesRespected =
    datedTasks.length > 0
      ? Math.round(((datedTasks.length - overdueTasks.length) / datedTasks.length) * 100)
      : tasks.length > 0
        ? 100
        : 0;

  const target = Math.max(15, dailyStudyTargetMinutes || 180);
  const studyTarget = Math.min(100, Math.round((todayStudyMinutes / target) * 100));

  // Focus consistency across last 7 days
  const last7 = new Set<string>();
  for (let i = 0; i < 7; i++) {
    const dt = new Date();
    dt.setDate(dt.getDate() - i);
    last7.add(getTodayKey(dt));
  }
  const activeDays = new Set(
    sessions.filter((s) => last7.has(s.date)).map((s) => s.date)
  ).size;
  const focusConsistency = Math.round((activeDays / 7) * 100);

  // Recovery rate: completed recoveries vs missed blocks
  const missedCount = events.filter((e) => e.eventType === 'missed_block').length;
  const recoveryCount = events.filter((e) => e.eventType === 'recovery_completed').length;
  const recoveryRate =
    missedCount > 0
      ? Math.min(100, Math.round((recoveryCount / missedCount) * 100))
      : recoveryCount > 0
        ? 100
        : sessions.length > 0
          ? 100
          : 0;

  // Weighted habit index (strictly framed as a habit metric, not personal worth)
  const overall = Math.round(
    tasksCompleted * 0.25 +
      deadlinesRespected * 0.25 +
      studyTarget * 0.2 +
      focusConsistency * 0.15 +
      recoveryRate * 0.15
  );

  return {
    hasData: true,
    overall,
    tasksCompleted,
    deadlinesRespected,
    studyTarget,
    focusConsistency,
    recoveryRate,
    verifiedEvidenceCount,
    todayStudyMinutes,
    todayProductiveScreenMinutes,
    todayDistractionScreenMinutes,
  };
}
