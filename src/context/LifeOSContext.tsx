import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { apiPost } from '../lib/api';
import { getTodayKey, makeId } from '../lib/date';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import { computeAccountability, type AccountabilityBreakdown } from '../lib/metrics';
import type {
  BehaviourEvent,
  BehaviourEventType,
  CareerTrack,
  ChatMessage,
  EvidenceVerdict,
  NavSection,
  ScheduleDay,
  ScreenLog,
  StudySession,
  Subject,
  Task,
  TaskEvidence,
  UserProfile,
  WeeklyReport,
} from '../types';

function stripUndefined<T>(obj: T): T {
  if (Array.isArray(obj)) {
    return obj.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (obj && typeof obj === 'object' && !(obj as { _methodName?: string })._methodName) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return obj;
}

export interface EvidenceSubmissionInput {
  screenshotDataUrl?: string;
  screenshotName?: string;
  screenshotBase64?: string;
  screenshotMimeType?: string;
  codeSnippet?: string;
  codeLanguage?: string;
  reflectionSummary?: string;
}

interface LifeOSContextValue {
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  profileLoading: boolean;
  tasks: Task[];
  todaySchedule: ScheduleDay | null;
  studySessions: StudySession[];
  screenLogs: ScreenLog[];
  subjects: Subject[];
  careerTracks: CareerTrack[];
  behaviourEvents: BehaviourEvent[];
  weeklyReports: WeeklyReport[];
  chatMessages: ChatMessage[];
  accountability: AccountabilityBreakdown;
  activeSection: NavSection;
  setActiveSection: (s: NavSection) => void;
  evaluatingTaskIds: string[];
  toast: { id: string; tone: 'info' | 'success' | 'warning' | 'error'; message: string } | null;
  showToast: (message: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
  dismissToast: () => void;
  signInGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  saveProfile: (partial: Partial<UserProfile>) => Promise<void>;
  createTask: (task: Omit<Task, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateTask: (taskId: string, partial: Partial<Task>) => Promise<void>;
  deleteTask: (taskId: string) => Promise<void>;
  submitTaskEvidence: (task: Task, submission: EvidenceSubmissionInput) => Promise<void>;
  saveScheduleDay: (dateId: string, data: Omit<ScheduleDay, 'ownerId' | 'date' | 'updatedAt'>) => Promise<void>;
  loadScheduleDay: (dateId: string) => Promise<ScheduleDay | null>;
  logStudySession: (session: Omit<StudySession, 'id' | 'ownerId' | 'completedAt'>) => Promise<void>;
  addScreenLog: (log: Omit<ScreenLog, 'id' | 'ownerId' | 'createdAt'>) => Promise<void>;
  addScreenLogsBulk: (logs: Array<Omit<ScreenLog, 'id' | 'ownerId' | 'createdAt'>>) => Promise<void>;
  deleteScreenLog: (logId: string) => Promise<void>;
  saveSubject: (subject: Omit<Subject, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<string>;
  deleteSubject: (subjectId: string) => Promise<void>;
  saveCareerTrack: (track: Omit<CareerTrack, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<string>;
  deleteCareerTrack: (trackId: string) => Promise<void>;
  logBehaviourEvent: (evt: Omit<BehaviourEvent, 'id' | 'ownerId' | 'createdAt'>) => Promise<void>;
  saveChatMessage: (role: 'user' | 'assistant', content: string, triggerType?: string) => Promise<void>;
  clearChatHistory: () => Promise<void>;
  saveWeeklyReport: (report: Omit<WeeklyReport, 'id' | 'ownerId' | 'createdAt'>) => Promise<string>;
  buildLiveContextSummary: () => string;
  exportAllDataJson: () => string;
  resetAllUserData: () => Promise<void>;
  deleteAccountAndData: () => Promise<void>;
}

const LifeOSContext = createContext<LifeOSContextValue | null>(null);

export const LifeOSProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);

  const [tasks, setTasks] = useState<Task[]>([]);
  const [todaySchedule, setTodaySchedule] = useState<ScheduleDay | null>(null);
  const [studySessions, setStudySessions] = useState<StudySession[]>([]);
  const [screenLogs, setScreenLogs] = useState<ScreenLog[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [careerTracks, setCareerTracks] = useState<CareerTrack[]>([]);
  const [behaviourEvents, setBehaviourEvents] = useState<BehaviourEvent[]>([]);
  const [weeklyReports, setWeeklyReports] = useState<WeeklyReport[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [evaluatingTaskIds, setEvaluatingTaskIds] = useState<string[]>([]);
  const [toast, setToast] = useState<LifeOSContextValue['toast']>(null);

  const showToast = useCallback(
    (message: string, tone: 'info' | 'success' | 'warning' | 'error' = 'info') => {
      const id = makeId('toast');
      setToast({ id, tone, message });
      setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 4500);
    },
    []
  );

  const dismissToast = useCallback(() => setToast(null), []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
      if (!fbUser) {
        setProfile(null);
        setProfileLoading(false);
        setTasks([]);
        setTodaySchedule(null);
        setStudySessions([]);
        setScreenLogs([]);
        setSubjects([]);
        setCareerTracks([]);
        setBehaviourEvents([]);
        setWeeklyReports([]);
        setChatMessages([]);
      } else {
        setProfileLoading(true);
      }
    });
    return unsub;
  }, []);

  const uid = user?.uid ?? null;
  const todayKey = getTodayKey();

  // Live Firestore subscriptions scoped to ownerId and bounded with limit()
  useEffect(() => {
    if (!authReady || !uid) return;

    const unsubs: Array<() => void> = [];

    // 1. User profile
    unsubs.push(
      onSnapshot(
        doc(db, 'users', uid),
        (snap) => {
          if (snap.exists()) {
            setProfile(snap.data() as UserProfile);
          } else {
            setProfile(null);
          }
          setProfileLoading(false);
        },
        (error) => handleFirestoreError(error, OperationType.GET, `users/${uid}`)
      )
    );

    // 2. Tasks
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'tasks'), where('ownerId', '==', uid), limit(150)),
        (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Task, 'id'>) }));
          list.sort((a, b) => (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31'));
          setTasks(list);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, `users/${uid}/tasks`)
      )
    );

    // 3. Today's schedule
    unsubs.push(
      onSnapshot(
        doc(db, 'users', uid, 'scheduleDays', todayKey),
        (snap) => {
          setTodaySchedule(snap.exists() ? (snap.data() as ScheduleDay) : null);
        },
        (error) => handleFirestoreError(error, OperationType.GET, `users/${uid}/scheduleDays/${todayKey}`)
      )
    );

    // 4. Study sessions
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'studySessions'), where('ownerId', '==', uid), limit(200)),
        (snap) => {
          setStudySessions(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudySession, 'id'>) }))
          );
        },
        (error) => handleFirestoreError(error, OperationType.LIST, `users/${uid}/studySessions`)
      )
    );

    // 5. Screen logs
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'screenLogs'), where('ownerId', '==', uid), limit(250)),
        (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ScreenLog, 'id'>) }));
          list.sort((a, b) => b.date.localeCompare(a.date));
          setScreenLogs(list);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, `users/${uid}/screenLogs`)
      )
    );

    // 6. Subjects
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'subjects'), where('ownerId', '==', uid), limit(40)),
        (snap) => {
          setSubjects(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Subject, 'id'>) })));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, `users/${uid}/subjects`)
      )
    );

    // 7. Career tracks
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'careerTracks'), where('ownerId', '==', uid), limit(30)),
        (snap) => {
          setCareerTracks(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CareerTrack, 'id'>) }))
          );
        },
        (error) => handleFirestoreError(error, OperationType.LIST, `users/${uid}/careerTracks`)
      )
    );

    // 8. Behaviour events
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'behaviourEvents'), where('ownerId', '==', uid), limit(150)),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<BehaviourEvent, 'id'>),
          }));
          list.sort((a, b) => {
            const ta = (a.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
            const tb = (b.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
            return tb - ta;
          });
          setBehaviourEvents(list);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, `users/${uid}/behaviourEvents`)
      )
    );

    // 9. Weekly reports
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'weeklyReports'), where('ownerId', '==', uid), limit(25)),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<WeeklyReport, 'id'>),
          }));
          list.sort((a, b) => b.weekRange.localeCompare(a.weekRange));
          setWeeklyReports(list);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, `users/${uid}/weeklyReports`)
      )
    );

    // 10. Mentor chat messages
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'chatMessages'), where('ownerId', '==', uid), limit(100)),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ChatMessage, 'id'>),
          }));
          list.sort((a, b) => {
            const ta = (a.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
            const tb = (b.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
            return ta - tb;
          });
          setChatMessages(list);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, `users/${uid}/chatMessages`)
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, uid, todayKey]);

  const accountability = useMemo(
    () =>
      computeAccountability(
        tasks,
        studySessions,
        screenLogs,
        behaviourEvents,
        profile?.dailyStudyTargetMinutes ?? 180
      ),
    [tasks, studySessions, screenLogs, behaviourEvents, profile?.dailyStudyTargetMinutes]
  );

  const signInGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      if (!msg.includes('popup-closed-by-user')) {
        showToast(msg, 'error');
      }
    }
  }, [showToast]);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
  }, []);

  const saveProfile = useCallback(
    async (partial: Partial<UserProfile>) => {
      if (!uid) return;
      const path = `users/${uid}`;
      try {
        if (!profile) {
          await setDoc(
            doc(db, 'users', uid),
            stripUndefined({
              ownerId: uid,
              email: user?.email || '',
              displayName: user?.displayName || '',
              photoURL: user?.photoURL || '',
              onboardingCompleted: false,
              dailyStudyTargetMinutes: 180,
              sessionLengthMinutes: 60,
              strictness: 'Strict',
              sleepStart: '23:00',
              sleepEnd: '07:00',
              morningCheckIn: '08:00',
              eveningCheckIn: '21:30',
              distractionLimitMinutes: 60,
              remindersEnabled: false,
              fixedConstraints: [],
              ...partial,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        } else {
          await updateDoc(
            doc(db, 'users', uid),
            stripUndefined({
              ...partial,
              updatedAt: serverTimestamp(),
            })
          );
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [uid, profile, user]
  );

  const logBehaviourEvent = useCallback(
    async (evt: Omit<BehaviourEvent, 'id' | 'ownerId' | 'createdAt'>) => {
      if (!uid) return;
      const id = makeId('evt');
      const path = `users/${uid}/behaviourEvents/${id}`;
      try {
        await setDoc(
          doc(db, 'users', uid, 'behaviourEvents', id),
          stripUndefined({
            ...evt,
            ownerId: uid,
            createdAt: serverTimestamp(),
          })
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [uid]
  );

  const createTask = useCallback(
    async (task: Omit<Task, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>): Promise<string> => {
      if (!uid) throw new Error('Not signed in');
      const id = makeId('task');
      const path = `users/${uid}/tasks/${id}`;
      try {
        await setDoc(
          doc(db, 'users', uid, 'tasks', id),
          stripUndefined({
            ...task,
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
        return id;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [uid]
  );

  const updateTask = useCallback(
    async (taskId: string, partial: Partial<Task>) => {
      if (!uid) return;
      const path = `users/${uid}/tasks/${taskId}`;
      try {
        const clean = { ...partial };
        delete (clean as { id?: string }).id;
        delete (clean as { ownerId?: string }).ownerId;
        delete (clean as { createdAt?: unknown }).createdAt;
        await updateDoc(
          doc(db, 'users', uid, 'tasks', taskId),
          stripUndefined({
            ...clean,
            updatedAt: serverTimestamp(),
          })
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [uid]
  );

  const deleteTask = useCallback(
    async (taskId: string) => {
      if (!uid) return;
      const path = `users/${uid}/tasks/${taskId}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'tasks', taskId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [uid]
  );

  // Evidence-Gated Completion + Background AI Mentor Evaluation
  const submitTaskEvidence = useCallback(
    async (task: Task, submission: EvidenceSubmissionInput) => {
      if (!uid) return;
      const nowIso = new Date().toISOString();
      const pendingEvidence: TaskEvidence = stripUndefined({
        screenshotDataUrl: submission.screenshotDataUrl,
        screenshotName: submission.screenshotName,
        codeSnippet: submission.codeSnippet,
        codeLanguage: submission.codeLanguage,
        reflectionSummary: submission.reflectionSummary,
        submittedAt: nowIso,
        aiVerdict: 'Pending' as EvidenceVerdict,
      });

      // 1. Immediately gate completion & persist submitted evidence
      await updateTask(task.id, {
        status: 'Completed',
        completedAt: nowIso,
        evidence: pendingEvidence,
      });

      await logBehaviourEvent({
        eventType: 'task_completed',
        title: `Completed: ${task.title}`,
        detail: `Evidence submitted (${[
          submission.screenshotName ? 'screenshot' : '',
          submission.codeSnippet ? 'code snippet' : '',
          submission.reflectionSummary ? 'reflection' : '',
        ]
          .filter(Boolean)
          .join(', ')}). Awaiting AI mentor audit.`,
        date: getTodayKey(),
      });

      showToast(`"${task.title}" marked Completed. AI Mentor is verifying your proof in the background.`, 'info');

      // 2. Dispatch non-blocking background evaluation
      setEvaluatingTaskIds((prev) => [...prev, task.id]);
      void (async () => {
        try {
          const result = await apiPost<{
            verdict: 'Verified' | 'Needs Improvement' | 'Weak Evidence';
            score: number;
            critique: string;
            strengths: string[];
            nextAction: string;
          }>('/api/tasks/evaluate-evidence', {
            strictness: profile?.strictness || 'Strict',
            taskTitle: task.title,
            taskDescription: task.description || '',
            proofRequirement: task.proofRequirement || '',
            category: task.category,
            codeSnippet: submission.codeSnippet || '',
            codeLanguage: submission.codeLanguage || '',
            reflectionSummary: submission.reflectionSummary || '',
            screenshotBase64: submission.screenshotBase64,
            screenshotMimeType: submission.screenshotMimeType,
          });

          const evaluatedEvidence: TaskEvidence = stripUndefined({
            ...pendingEvidence,
            aiVerdict: result.verdict,
            aiScore: Math.round(Math.max(0, Math.min(100, result.score || 0))),
            aiCritique: result.critique,
            aiStrengths: result.strengths?.slice(0, 5) || [],
            aiNextAction: result.nextAction,
            evaluatedAt: new Date().toISOString(),
          });

          await updateTask(task.id, { evidence: evaluatedEvidence });

          const eventType: BehaviourEventType =
            result.verdict === 'Verified' ? 'evidence_verified' : 'evidence_needs_work';
          await logBehaviourEvent({
            eventType,
            classification: result.verdict,
            title: `Evidence audit: ${task.title} (${result.verdict})`,
            detail: result.critique,
            mentorResponse: result.nextAction,
            date: getTodayKey(),
          });

          showToast(
            `Mentor audit ready for "${task.title}": ${result.verdict} (${Math.round(result.score)}/100).`,
            result.verdict === 'Verified' ? 'success' : 'warning'
          );
        } catch (err) {
          console.error('Background evidence audit error:', err);
          showToast(
            `Could not complete AI audit for "${task.title}". Your evidence is saved.`,
            'warning'
          );
        } finally {
          setEvaluatingTaskIds((prev) => prev.filter((id) => id !== task.id));
        }
      })();
    },
    [uid, profile?.strictness, updateTask, logBehaviourEvent, showToast]
  );

  const saveScheduleDay = useCallback(
    async (dateId: string, data: Omit<ScheduleDay, 'ownerId' | 'date' | 'updatedAt'>) => {
      if (!uid) return;
      const path = `users/${uid}/scheduleDays/${dateId}`;
      try {
        await setDoc(
          doc(db, 'users', uid, 'scheduleDays', dateId),
          stripUndefined({
            ownerId: uid,
            date: dateId,
            summary: data.summary || '',
            focusMinutesPlanned: data.focusMinutesPlanned ?? 0,
            generatedAt: data.generatedAt || new Date().toISOString(),
            blocks: data.blocks.slice(0, 40),
            updatedAt: serverTimestamp(),
          })
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [uid]
  );

  const loadScheduleDay = useCallback(
    async (dateId: string): Promise<ScheduleDay | null> => {
      if (!uid) return null;
      const path = `users/${uid}/scheduleDays/${dateId}`;
      try {
        const snap = await getDoc(doc(db, 'users', uid, 'scheduleDays', dateId));
        return snap.exists() ? (snap.data() as ScheduleDay) : null;
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, path);
      }
    },
    [uid]
  );

  const logStudySession = useCallback(
    async (session: Omit<StudySession, 'id' | 'ownerId' | 'completedAt'>) => {
      if (!uid) return;
      const id = makeId('sess');
      const path = `users/${uid}/studySessions/${id}`;
      try {
        await setDoc(
          doc(db, 'users', uid, 'studySessions', id),
          stripUndefined({
            ...session,
            ownerId: uid,
            completedAt: serverTimestamp(),
          })
        );
        if (session.type === 'recovery') {
          await logBehaviourEvent({
            eventType: 'recovery_completed',
            title: `Recovery sprint completed: ${session.label}`,
            detail: `${session.durationMinutes} minute recovery sprint finished.`,
            date: session.date,
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [uid, logBehaviourEvent]
  );

  const addScreenLog = useCallback(
    async (log: Omit<ScreenLog, 'id' | 'ownerId' | 'createdAt'>) => {
      if (!uid) return;
      const id = makeId('scr');
      const path = `users/${uid}/screenLogs/${id}`;
      try {
        await setDoc(
          doc(db, 'users', uid, 'screenLogs', id),
          stripUndefined({
            ...log,
            ownerId: uid,
            createdAt: serverTimestamp(),
          })
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [uid]
  );

  const addScreenLogsBulk = useCallback(
    async (logs: Array<Omit<ScreenLog, 'id' | 'ownerId' | 'createdAt'>>) => {
      if (!uid || logs.length === 0) return;
      const path = `users/${uid}/screenLogs`;
      try {
        const batch = writeBatch(db);
        logs.slice(0, 100).forEach((log) => {
          const id = makeId('scr');
          batch.set(
            doc(db, 'users', uid, 'screenLogs', id),
            stripUndefined({
              ...log,
              ownerId: uid,
              createdAt: serverTimestamp(),
            })
          );
        });
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [uid]
  );

  const deleteScreenLog = useCallback(
    async (logId: string) => {
      if (!uid) return;
      const path = `users/${uid}/screenLogs/${logId}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'screenLogs', logId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [uid]
  );

  const saveSubject = useCallback(
    async (
      subject: Omit<Subject, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
      existingId?: string
    ): Promise<string> => {
      if (!uid) throw new Error('Not signed in');
      const id = existingId || makeId('subj');
      const path = `users/${uid}/subjects/${id}`;
      try {
        if (existingId) {
          await updateDoc(
            doc(db, 'users', uid, 'subjects', id),
            stripUndefined({
              ...subject,
              updatedAt: serverTimestamp(),
            })
          );
        } else {
          await setDoc(
            doc(db, 'users', uid, 'subjects', id),
            stripUndefined({
              ...subject,
              ownerId: uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        }
        return id;
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [uid]
  );

  const deleteSubject = useCallback(
    async (subjectId: string) => {
      if (!uid) return;
      const path = `users/${uid}/subjects/${subjectId}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'subjects', subjectId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [uid]
  );

  const saveCareerTrack = useCallback(
    async (
      track: Omit<CareerTrack, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
      existingId?: string
    ): Promise<string> => {
      if (!uid) throw new Error('Not signed in');
      const id = existingId || makeId('track');
      const path = `users/${uid}/careerTracks/${id}`;
      try {
        if (existingId) {
          await updateDoc(
            doc(db, 'users', uid, 'careerTracks', id),
            stripUndefined({
              ...track,
              updatedAt: serverTimestamp(),
            })
          );
        } else {
          await setDoc(
            doc(db, 'users', uid, 'careerTracks', id),
            stripUndefined({
              ...track,
              ownerId: uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        }
        return id;
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [uid]
  );

  const deleteCareerTrack = useCallback(
    async (trackId: string) => {
      if (!uid) return;
      const path = `users/${uid}/careerTracks/${trackId}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'careerTracks', trackId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [uid]
  );

  const saveChatMessage = useCallback(
    async (role: 'user' | 'assistant', content: string, triggerType?: string) => {
      if (!uid || !content.trim()) return;
      const id = makeId('msg');
      const path = `users/${uid}/chatMessages/${id}`;
      try {
        await setDoc(
          doc(db, 'users', uid, 'chatMessages', id),
          stripUndefined({
            ownerId: uid,
            role,
            content: content.slice(0, 12000),
            triggerType,
            createdAt: serverTimestamp(),
          })
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [uid]
  );

  const clearChatHistory = useCallback(async () => {
    if (!uid) return;
    const path = `users/${uid}/chatMessages`;
    try {
      const snap = await getDocs(query(collection(db, 'users', uid, 'chatMessages'), where('ownerId', '==', uid), limit(200)));
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }, [uid]);

  const saveWeeklyReport = useCallback(
    async (report: Omit<WeeklyReport, 'id' | 'ownerId' | 'createdAt'>): Promise<string> => {
      if (!uid) throw new Error('Not signed in');
      const id = makeId('rep');
      const path = `users/${uid}/weeklyReports/${id}`;
      try {
        await setDoc(
          doc(db, 'users', uid, 'weeklyReports', id),
          stripUndefined({
            ...report,
            ownerId: uid,
            createdAt: serverTimestamp(),
          })
        );
        return id;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [uid]
  );

  const buildLiveContextSummary = useCallback(() => {
    const openTasks = tasks.filter((t) => t.status !== 'Completed');
    const overdueTasks = openTasks.filter((t) => t.dueDate && t.dueDate < todayKey);
    const missedEvents = behaviourEvents.filter((e) => e.eventType === 'missed_block').slice(0, 5);
    const todayBlocks = todaySchedule?.blocks || [];

    return [
      `Date: ${todayKey}`,
      `Profile: Name=${profile?.displayName || 'Unknown'}, Status=${profile?.status || 'Not set'}, Field=${profile?.field || 'Not set'}, Institution=${profile?.institution || 'Not set'}, Timeline=${profile?.timeline || 'Not set'}`,
      `Goals: ${profile?.goals || 'Not set'}`,
      `Challenges: ${profile?.challenges || 'Not set'}`,
      `Known Patterns: ${profile?.behaviourPatterns || 'Not set'}`,
      `Daily Study Target: ${profile?.dailyStudyTargetMinutes ?? 180}m | Today Logged: ${accountability.todayStudyMinutes}m`,
      `Today Screen Time: Productive=${accountability.todayProductiveScreenMinutes}m, Distracting=${accountability.todayDistractionScreenMinutes}m (Limit: ${profile?.distractionLimitMinutes ?? 60}m)`,
      `Habit Accountability Index: ${accountability.hasData ? `${accountability.overall}/100` : 'No data yet'}`,
      `Tasks: ${openTasks.length} open (${overdueTasks.length} overdue), ${tasks.filter((t) => t.status === 'Completed').length} completed`,
      openTasks.length
        ? `Top Open Tasks: ${openTasks.slice(0, 8).map((t) => `"${t.title}" [${t.priority}, due ${t.dueDate || 'unscheduled'}, ${t.status}]`).join('; ')}`
        : 'Open Tasks: None yet.',
      todayBlocks.length
        ? `Today Schedule Blocks: ${todayBlocks.map((b) => `${b.startTime}-${b.endTime} ${b.title} (${b.status})`).join('; ')}`
        : 'Today Schedule: Not generated yet.',
      missedEvents.length
        ? `Recent Missed Blocks: ${missedEvents.map((e) => `${e.date} "${e.title}" [${e.classification || 'Unclassified'}]`).join('; ')}`
        : 'Recent Missed Blocks: None recorded.',
    ].join('\n');
  }, [profile, tasks, todayKey, accountability, todaySchedule, behaviourEvents]);

  const exportAllDataJson = useCallback(() => {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        profile,
        tasks,
        todaySchedule,
        studySessions,
        screenLogs,
        subjects,
        careerTracks,
        behaviourEvents,
        weeklyReports,
        chatMessages,
      },
      null,
      2
    );
  }, [
    profile,
    tasks,
    todaySchedule,
    studySessions,
    screenLogs,
    subjects,
    careerTracks,
    behaviourEvents,
    weeklyReports,
    chatMessages,
  ]);

  const wipeSubcollections = useCallback(async () => {
    if (!uid) return;
    const colNames = [
      'tasks',
      'scheduleDays',
      'studySessions',
      'screenLogs',
      'subjects',
      'careerTracks',
      'behaviourEvents',
      'weeklyReports',
      'chatMessages',
    ];
    for (const colName of colNames) {
      const snap = await getDocs(
        query(collection(db, 'users', uid, colName), where('ownerId', '==', uid), limit(250))
      );
      if (snap.empty) continue;
      if (colName === 'subjects') {
        for (const subjDoc of snap.docs) {
          const msgSnap = await getDocs(
            query(collection(db, 'users', uid, 'subjects', subjDoc.id, 'messages'), where('ownerId', '==', uid), limit(250))
          );
          if (!msgSnap.empty) {
            const b = writeBatch(db);
            msgSnap.docs.forEach((m) => b.delete(m.ref));
            await b.commit();
          }
        }
      }
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  }, [uid]);

  const resetAllUserData = useCallback(async () => {
    if (!uid) return;
    await wipeSubcollections();
    await updateDoc(doc(db, 'users', uid), {
      onboardingCompleted: false,
      updatedAt: serverTimestamp(),
    });
    showToast('All recorded LIFEOS data has been reset.', 'success');
  }, [uid, wipeSubcollections, showToast]);

  const deleteAccountAndData = useCallback(async () => {
    if (!uid) return;
    await wipeSubcollections();
    await deleteDoc(doc(db, 'users', uid));
    await signOut(auth);
  }, [uid, wipeSubcollections]);

  const value: LifeOSContextValue = {
    authReady,
    user,
    profile,
    profileLoading,
    tasks,
    todaySchedule,
    studySessions,
    screenLogs,
    subjects,
    careerTracks,
    behaviourEvents,
    weeklyReports,
    chatMessages,
    accountability,
    activeSection,
    setActiveSection,
    evaluatingTaskIds,
    toast,
    showToast,
    dismissToast,
    signInGoogle,
    signOutUser,
    saveProfile,
    createTask,
    updateTask,
    deleteTask,
    submitTaskEvidence,
    saveScheduleDay,
    loadScheduleDay,
    logStudySession,
    addScreenLog,
    addScreenLogsBulk,
    deleteScreenLog,
    saveSubject,
    deleteSubject,
    saveCareerTrack,
    deleteCareerTrack,
    logBehaviourEvent,
    saveChatMessage,
    clearChatHistory,
    saveWeeklyReport,
    buildLiveContextSummary,
    exportAllDataJson,
    resetAllUserData,
    deleteAccountAndData,
  };

  return <LifeOSContext.Provider value={value}>{children}</LifeOSContext.Provider>;
};

export function useLifeOS() {
  const ctx = useContext(LifeOSContext);
  if (!ctx) throw new Error('useLifeOS must be used inside LifeOSProvider');
  return ctx;
}
