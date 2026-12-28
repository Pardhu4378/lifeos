export type StrictnessLevel = 'Balanced' | 'Strict' | 'Intense';

export type TaskCategory = 'Academic' | 'Assignments' | 'Labs' | 'Exams' | 'Projects' | 'Career';
export type TaskPriority = 'Critical' | 'High' | 'Medium' | 'Low';
export type TaskStatus = 'Not Started' | 'In Progress' | 'Completed' | 'Overdue' | 'Rescheduled';
export type TaskDifficulty = 'Easy' | 'Moderate' | 'Hard' | 'Intense';

export type ScheduleBlockStatus = 'Not Started' | 'In Progress' | 'Completed' | 'Missed' | 'Rescheduled';
export type ScheduleBlockType = 'fixed' | 'sleep' | 'meal' | 'commute' | 'focus' | 'recovery' | 'break' | 'career' | 'review';

export type MissClassification = 'Emergency' | 'Poor Planning' | 'Procrastination' | 'Distraction';

export type TutorMode =
  | 'Beginner Teaching'
  | 'Examination'
  | 'Viva'
  | 'Coding Practice'
  | 'Revision'
  | 'Mock Test';

export type ScreenCategory =
  | 'Academic'
  | 'Coding'
  | 'Career'
  | 'Social Media'
  | 'Gaming'
  | 'Entertainment'
  | 'Other';

export type EvidenceVerdict = 'Pending' | 'Verified' | 'Needs Improvement' | 'Weak Evidence';

export interface FixedConstraint {
  id: string;
  label: string;
  startTime: string; // HH:MM
  endTime: string;   // HH:MM
  kind: 'class' | 'work' | 'commute' | 'meal' | 'other';
  days: string[];    // e.g. ['Mon','Tue','Wed','Thu','Fri']
}

export interface UserProfile {
  ownerId: string;
  email?: string;
  displayName?: string;
  photoURL?: string;
  onboardingCompleted: boolean;
  status?: string;
  field?: string;
  institution?: string;
  timeline?: string;
  goals?: string;
  challenges?: string;
  behaviourPatterns?: string;
  learningPreferences?: string;
  careerTargets?: string;
  targetSkills?: string;
  sleepStart?: string;
  sleepEnd?: string;
  dailyStudyTargetMinutes: number;
  sessionLengthMinutes?: number;
  strictness: StrictnessLevel;
  morningCheckIn?: string;
  eveningCheckIn?: string;
  distractionLimitMinutes?: number;
  remindersEnabled?: boolean;
  fixedConstraints?: FixedConstraint[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TaskMilestone {
  id: string;
  title: string;
  estimatedMinutes: number;
  completed: boolean;
  phase?: 'Learn' | 'Practice' | 'Build' | 'Revision' | 'Mock Eval';
}

export interface TaskEvidence {
  screenshotDataUrl?: string;
  screenshotName?: string;
  codeSnippet?: string;
  codeLanguage?: string;
  reflectionSummary?: string;
  submittedAt: string;
  aiVerdict: EvidenceVerdict;
  aiScore?: number;
  aiCritique?: string;
  aiStrengths?: string[];
  aiNextAction?: string;
  evaluatedAt?: string;
}

export interface Task {
  id: string;
  ownerId: string;
  title: string;
  description?: string;
  category: TaskCategory;
  priority: TaskPriority;
  status: TaskStatus;
  difficulty?: TaskDifficulty;
  preparationLevel?: number;
  dueDate?: string;
  estimatedMinutes: number;
  proofRequirement?: string;
  followUpQuestions?: string[];
  milestones?: TaskMilestone[];
  evidence?: TaskEvidence;
  completedAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ScheduleBlock {
  id: string;
  startTime: string; // HH:MM
  endTime: string;   // HH:MM
  title: string;
  type: ScheduleBlockType;
  expectedOutput: string;
  priority: TaskPriority;
  status: ScheduleBlockStatus;
  reasoning: string;
  linkedTaskId?: string;
  missReason?: string;
  missClassification?: MissClassification;
  mentorFeedback?: string;
}

export interface ScheduleDay {
  ownerId: string;
  date: string; // YYYY-MM-DD
  summary?: string;
  focusMinutesPlanned?: number;
  generatedAt?: string;
  blocks: ScheduleBlock[];
  updatedAt?: unknown;
}

export interface ChatMessage {
  id: string;
  ownerId: string;
  role: 'user' | 'assistant';
  content: string;
  triggerType?: string;
  createdAt?: unknown;
}

export interface StudySession {
  id: string;
  ownerId: string;
  label: string;
  type: 'focus' | 'recovery' | 'deep-work';
  durationMinutes: number;
  taskId?: string;
  date: string;
  hourOfDay?: number;
  completedAt?: unknown;
}

export interface ScreenLog {
  id: string;
  ownerId: string;
  appOrSite: string;
  category: ScreenCategory;
  minutes: number;
  date: string;
  source: 'manual' | 'csv' | 'json';
  notes?: string;
  createdAt?: unknown;
}

export interface Subject {
  id: string;
  ownerId: string;
  name: string;
  masteryPercent: number;
  weakTopics?: string;
  upcomingEval?: string;
  notes?: string;
  preferredMode?: TutorMode;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TutorMessage {
  id: string;
  ownerId: string;
  role: 'user' | 'assistant';
  mode: TutorMode;
  content: string;
  createdAt?: unknown;
}

export interface CareerMilestone {
  id: string;
  title: string;
  completed: boolean;
  targetDate?: string;
}

export interface CareerTrack {
  id: string;
  ownerId: string;
  title: string;
  targetDate?: string;
  progressPercent: number;
  problemsSolved?: number;
  projectsBuilt?: number;
  notes?: string;
  milestones?: CareerMilestone[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type BehaviourEventType =
  | 'missed_block'
  | 'recovery_completed'
  | 'evidence_verified'
  | 'evidence_needs_work'
  | 'schedule_generated'
  | 'task_completed'
  | 'distraction_alert';

export interface BehaviourEvent {
  id: string;
  ownerId: string;
  eventType: BehaviourEventType;
  classification?: string;
  title: string;
  detail?: string;
  mentorResponse?: string;
  date: string;
  createdAt?: unknown;
}

export interface WeeklyReport {
  id: string;
  ownerId: string;
  weekRange: string;
  headline: string;
  summary: string;
  wins?: string[];
  gaps?: string[];
  nextWeekFocus?: string[];
  accountabilityScore: number;
  createdAt?: unknown;
}

export type NavSection =
  | 'dashboard'
  | 'mentor'
  | 'schedule'
  | 'tasks'
  | 'tutor'
  | 'screentime'
  | 'career'
  | 'analytics'
  | 'settings';
