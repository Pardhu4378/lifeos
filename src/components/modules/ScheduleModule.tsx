import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useLifeOS } from '../../context/LifeOSContext';
import { apiPost } from '../../lib/api';
import {
  formatDateReadable,
  formatTimeDisplay,
  getDayShort,
  getTodayKey,
  makeId,
  minutesToDuration,
  timeToMinutes,
} from '../../lib/date';
import type {
  FixedConstraint,
  MissClassification,
  ScheduleBlock,
  ScheduleBlockStatus,
  ScheduleBlockType,
  ScheduleDay,
  TaskPriority,
} from '../../types';

const BLOCK_TYPE_COLORS: Record<ScheduleBlockType, string> = {
  focus: 'text-indigo-300',
  recovery: 'text-amber-300',
  career: 'text-blue-300',
  fixed: 'text-[#9CA4BA]',
  commute: 'text-[#9CA4BA]',
  meal: 'text-emerald-300',
  break: 'text-[#6E7790]',
  review: 'text-indigo-300',
  sleep: 'text-[#6E7790]',
};

const BLOCK_TYPE_LABELS: Record<ScheduleBlockType, string> = {
  focus: 'Deep Focus',
  recovery: 'Recovery Sprint',
  career: 'Career Track',
  fixed: 'Fixed Obligation',
  commute: 'Commute',
  meal: 'Meal Break',
  break: 'Rest Break',
  review: 'Daily Review',
  sleep: 'Protected Sleep',
};

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const ScheduleModule: React.FC = () => {
  const {
    profile,
    tasks,
    todaySchedule,
    behaviourEvents,
    saveScheduleDay,
    loadScheduleDay,
    saveProfile,
    logBehaviourEvent,
    setActiveSection,
    showToast,
  } = useLifeOS();

  const today = getTodayKey();
  const [selectedDate, setSelectedDate] = useState(today);
  const [schedule, setSchedule] = useState<ScheduleDay | null>(todaySchedule);
  const [loadingDate, setLoadingDate] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [energyNote, setEnergyNote] = useState('');
  const [showConstraintsPanel, setShowConstraintsPanel] = useState(false);

  // Quick constraint editor
  const [constraintLabel, setConstraintLabel] = useState('');
  const [constraintStart, setConstraintStart] = useState('09:00');
  const [constraintEnd, setConstraintEnd] = useState('11:00');
  const [constraintKind, setConstraintKind] = useState<FixedConstraint['kind']>('class');

  // Custom manual block form
  const [showAddBlock, setShowAddBlock] = useState(false);
  const [blockTitle, setBlockTitle] = useState('');
  const [blockStart, setBlockStart] = useState('16:00');
  const [blockEnd, setBlockEnd] = useState('17:00');
  const [blockOutput, setBlockOutput] = useState('');
  const [blockType, setBlockType] = useState<ScheduleBlockType>('focus');
  const [blockPriority, setBlockPriority] = useState<TaskPriority>('Medium');

  // Missed block recovery modal
  const [recoveryTarget, setRecoveryTarget] = useState<ScheduleBlock | null>(null);
  const [missReason, setMissReason] = useState('');
  const [evaluatingMiss, setEvaluatingMiss] = useState(false);
  const [recoveryResult, setRecoveryResult] = useState<{
    classification: MissClassification;
    mentorResponse: string;
    patternNote: string;
    recoveryBlock: {
      title: string;
      startTime: string;
      endTime: string;
      expectedOutput: string;
      reasoning: string;
      priority: TaskPriority;
    };
  } | null>(null);

  useEffect(() => {
    if (selectedDate === today) {
      setSchedule(todaySchedule);
      return;
    }
    let cancelled = false;
    setLoadingDate(true);
    void loadScheduleDay(selectedDate)
      .then((res) => {
        if (!cancelled) setSchedule(res);
      })
      .finally(() => {
        if (!cancelled) setLoadingDate(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedDate, today, todaySchedule, loadScheduleDay]);

  const handleGenerateTimetable = async () => {
    setGenerating(true);
    try {
      const now = new Date();
      const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const recentMissed = behaviourEvents
        .filter((e) => e.eventType === 'missed_block')
        .slice(0, 5)
        .map((e) => `${e.date} "${e.title}" (${e.classification || 'Unclassified'})`)
        .join('; ');

      const result = await apiPost<{
        summary: string;
        focusMinutesPlanned: number;
        blocks: Array<{
          startTime: string;
          endTime: string;
          title: string;
          type: ScheduleBlockType;
          expectedOutput: string;
          priority: TaskPriority;
          reasoning: string;
          linkedTaskId?: string;
        }>;
      }>('/api/schedule/generate', {
        date: selectedDate,
        dayOfWeek: getDayShort(selectedDate),
        startFromTime: selectedDate === today ? currentHHMM : undefined,
        strictness: profile?.strictness || 'Strict',
        sleepStart: profile?.sleepStart || '23:00',
        sleepEnd: profile?.sleepEnd || '07:00',
        dailyStudyTargetMinutes: profile?.dailyStudyTargetMinutes ?? 180,
        sessionLengthMinutes: profile?.sessionLengthMinutes ?? 60,
        energyNote: energyNote.trim(),
        fixedConstraints: profile?.fixedConstraints || [],
        tasks: tasks.slice(0, 35).map((t) => ({
          id: t.id,
          title: t.title,
          category: t.category,
          priority: t.priority,
          status: t.status,
          difficulty: t.difficulty,
          preparationLevel: t.preparationLevel,
          dueDate: t.dueDate,
          estimatedMinutes: t.estimatedMinutes,
          proofRequirement: t.proofRequirement,
        })),
        recentMissedSummary: recentMissed,
      });

      const formattedBlocks: ScheduleBlock[] = (result.blocks || []).map((b) => ({
        id: makeId('blk'),
        startTime: b.startTime,
        endTime: b.endTime,
        title: b.title,
        type: b.type,
        expectedOutput: b.expectedOutput,
        priority: b.priority,
        status: 'Not Started',
        reasoning: b.reasoning,
        linkedTaskId: b.linkedTaskId || undefined,
      }));

      await saveScheduleDay(selectedDate, {
        summary: result.summary,
        focusMinutesPlanned: result.focusMinutesPlanned,
        generatedAt: new Date().toISOString(),
        blocks: formattedBlocks,
      });

      if (selectedDate !== today) {
        const refreshed = await loadScheduleDay(selectedDate);
        setSchedule(refreshed);
      }

      await logBehaviourEvent({
        eventType: 'schedule_generated',
        title: `Autonomous timetable generated for ${selectedDate}`,
        detail: `${formattedBlocks.length} blocks planned (${result.focusMinutesPlanned}m focused study).`,
        date: today,
      });

      showToast(`Generated ${formattedBlocks.length} time blocks with slot reasonings.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to generate timetable.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const updateBlockStatus = async (block: ScheduleBlock, status: ScheduleBlockStatus) => {
    if (!schedule) return;
    if (status === 'Missed') {
      setRecoveryTarget(block);
      setMissReason('');
      setRecoveryResult(null);
      return;
    }
    const nextBlocks = schedule.blocks.map((b) => (b.id === block.id ? { ...b, status } : b));
    await saveScheduleDay(selectedDate, {
      summary: schedule.summary,
      focusMinutesPlanned: schedule.focusMinutesPlanned,
      generatedAt: schedule.generatedAt,
      blocks: nextBlocks,
    });
    if (selectedDate !== today) {
      setSchedule({ ...schedule, blocks: nextBlocks });
    }
  };

  const submitMissedBlockEvaluation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recoveryTarget || missReason.trim().length < 3) {
      showToast('Briefly explain why this block was missed.', 'warning');
      return;
    }
    setEvaluatingMiss(true);
    try {
      const historySummary = behaviourEvents
        .filter((ev) => ev.eventType === 'missed_block')
        .slice(0, 6)
        .map((ev) => `${ev.date}: ${ev.title} -> ${ev.classification || 'Unknown'} (${ev.detail || ''})`)
        .join(' | ');

      const now = new Date();
      const suggestedMin = Math.min(21 * 60 + 30, now.getHours() * 60 + now.getMinutes() + 15);
      const suggestedHHMM = `${String(Math.floor(suggestedMin / 60)).padStart(2, '0')}:${String(
        suggestedMin % 60
      ).padStart(2, '0')}`;

      const res = await apiPost<NonNullable<typeof recoveryResult>>('/api/schedule/recover', {
        strictness: profile?.strictness || 'Strict',
        block: {
          title: recoveryTarget.title,
          startTime: recoveryTarget.startTime,
          endTime: recoveryTarget.endTime,
          expectedOutput: recoveryTarget.expectedOutput,
          priority: recoveryTarget.priority,
        },
        reason: missReason.trim(),
        historySummary,
        sleepStart: profile?.sleepStart || '23:00',
        suggestedRecoveryStart: suggestedHHMM,
      });

      setRecoveryResult(res);

      // Update original block as Missed with mentor classification
      if (schedule) {
        const nextBlocks: ScheduleBlock[] = schedule.blocks.map((b) =>
          b.id === recoveryTarget.id
            ? {
                ...b,
                status: 'Missed' as ScheduleBlockStatus,
                missReason: missReason.trim(),
                missClassification: res.classification,
                mentorFeedback: res.mentorResponse,
              }
            : b
        );
        await saveScheduleDay(selectedDate, {
          summary: schedule.summary,
          focusMinutesPlanned: schedule.focusMinutesPlanned,
          generatedAt: schedule.generatedAt,
          blocks: nextBlocks,
        });
        if (selectedDate !== today) setSchedule({ ...schedule, blocks: nextBlocks });
      }

      await logBehaviourEvent({
        eventType: 'missed_block',
        classification: res.classification,
        title: `Missed: ${recoveryTarget.title}`,
        detail: missReason.trim(),
        mentorResponse: res.mentorResponse,
        date: selectedDate,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Recovery evaluation failed.', 'error');
    } finally {
      setEvaluatingMiss(false);
    }
  };

  const acceptRecoveryBlock = async () => {
    if (!schedule || !recoveryResult) return;
    const newBlock: ScheduleBlock = {
      id: makeId('rec'),
      startTime: recoveryResult.recoveryBlock.startTime,
      endTime: recoveryResult.recoveryBlock.endTime,
      title: recoveryResult.recoveryBlock.title,
      type: 'recovery',
      expectedOutput: recoveryResult.recoveryBlock.expectedOutput,
      priority: recoveryResult.recoveryBlock.priority,
      status: 'Not Started',
      reasoning: recoveryResult.recoveryBlock.reasoning,
    };
    const nextBlocks = [...schedule.blocks, newBlock].sort(
      (a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime)
    );
    await saveScheduleDay(selectedDate, {
      summary: schedule.summary,
      focusMinutesPlanned: schedule.focusMinutesPlanned,
      generatedAt: schedule.generatedAt,
      blocks: nextBlocks,
    });
    if (selectedDate !== today) setSchedule({ ...schedule, blocks: nextBlocks });
    setRecoveryTarget(null);
    setRecoveryResult(null);
    showToast('Safe recovery sprint added to your schedule.', 'success');
  };

  const handleAddManualBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockTitle.trim()) return;
    const newBlock: ScheduleBlock = {
      id: makeId('blk'),
      startTime: blockStart,
      endTime: blockEnd,
      title: blockTitle.trim(),
      type: blockType,
      expectedOutput: blockOutput.trim() || 'Complete the planned session and log progress.',
      priority: blockPriority,
      status: 'Not Started',
      reasoning: 'Manually added by you to protect this time window.',
    };
    const existingBlocks = schedule?.blocks || [];
    const nextBlocks = [...existingBlocks, newBlock].sort(
      (a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime)
    );
    await saveScheduleDay(selectedDate, {
      summary: schedule?.summary || 'Custom daily schedule.',
      focusMinutesPlanned: nextBlocks
        .filter((b) => b.type === 'focus' || b.type === 'recovery' || b.type === 'career')
        .reduce((acc, b) => acc + Math.max(0, timeToMinutes(b.endTime) - timeToMinutes(b.startTime)), 0),
      generatedAt: schedule?.generatedAt || new Date().toISOString(),
      blocks: nextBlocks,
    });
    if (selectedDate !== today) {
      const refreshed = await loadScheduleDay(selectedDate);
      setSchedule(refreshed);
    }
    setBlockTitle('');
    setBlockOutput('');
    setShowAddBlock(false);
    showToast('Time block added.', 'success');
  };

  const handleAddQuickConstraint = async () => {
    if (!constraintLabel.trim()) return;
    const updated: FixedConstraint[] = [
      ...(profile?.fixedConstraints || []),
      {
        id: makeId('fc'),
        label: constraintLabel.trim(),
        startTime: constraintStart,
        endTime: constraintEnd,
        kind: constraintKind,
        days: [...DAYS],
      },
    ].slice(0, 24);
    await saveProfile({ fixedConstraints: updated });
    setConstraintLabel('');
    showToast('Fixed constraint saved to your profile.', 'success');
  };

  const blocks = schedule?.blocks || [];
  const completedCount = blocks.filter((b) => b.status === 'Completed').length;
  const openTasksCount = tasks.filter((t) => t.status !== 'Completed').length;

  return (
    <div className="space-y-6 animate-settle">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs text-[#9CA4BA]">
            Protected sleep: <span className="font-mono tabular-nums">{profile?.sleepStart || '23:00'}–{profile?.sleepEnd || '07:00'}</span>
            <span className="mx-2 text-[#525B72]">·</span>
            <span>{openTasksCount} open task{openTasksCount === 1 ? '' : 's'} queued</span>
            <span className="mx-2 text-[#525B72]">·</span>
            <span>Target {minutesToDuration(profile?.dailyStudyTargetMinutes ?? 180)}</span>
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-[#F1F3F9]">
            Autonomous Daily Schedule
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="rounded-lg border border-[#232838] bg-[#12151E] px-3 py-2 font-mono text-xs text-[#F1F3F9]"
          />
          <button
            onClick={() => void handleGenerateTimetable()}
            disabled={generating}
            className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-indigo-500 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-indigo-400 disabled:opacity-60"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {generating ? 'Optimizing Day...' : 'Generate AI Timetable'}
          </button>
        </div>
      </div>

      {/* Generation Controls Bar */}
      <div className="rounded-2xl border border-[#232838] bg-[#12151E] p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            value={energyNote}
            onChange={(e) => setEnergyNote(e.target.value)}
            placeholder="Optional note for AI scheduler (e.g., tired after lab, prioritize exam revision before 2 PM)..."
            className="flex-1 rounded-lg border border-[#232838] bg-[#0B0D12] px-3.5 py-2 text-xs text-[#F1F3F9] placeholder-[#525B72] focus:border-indigo-500 focus:outline-none"
          />
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setShowConstraintsPanel((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-xs font-medium text-[#9CA4BA] hover:text-[#F1F3F9]"
            >
              Constraints ({profile?.fixedConstraints?.length || 0})
              {showConstraintsPanel ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
            <button
              onClick={() => setShowAddBlock((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-xs font-medium text-[#9CA4BA] hover:text-[#F1F3F9]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Block
            </button>
          </div>
        </div>

        {/* Collapsible Quick Constraints Panel */}
        {showConstraintsPanel && (
          <div className="mt-4 border-t border-[#232838] pt-4">
            <p className="text-xs font-medium text-[#F1F3F9]">
              Fixed constraints respected by the AI scheduler
            </p>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-12">
              <input
                value={constraintLabel}
                onChange={(e) => setConstraintLabel(e.target.value)}
                placeholder="e.g., Operating Systems Lecture"
                className="rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-1.5 text-xs text-[#F1F3F9] sm:col-span-4"
              />
              <select
                value={constraintKind}
                onChange={(e) => setConstraintKind(e.target.value as FixedConstraint['kind'])}
                className="rounded-lg border border-[#232838] bg-[#0B0D12] px-2 py-1.5 text-xs text-[#F1F3F9] sm:col-span-2"
              >
                <option value="class">Class</option>
                <option value="work">Work</option>
                <option value="commute">Commute</option>
                <option value="meal">Meal</option>
                <option value="other">Other</option>
              </select>
              <input
                type="time"
                value={constraintStart}
                onChange={(e) => setConstraintStart(e.target.value)}
                className="rounded-lg border border-[#232838] bg-[#0B0D12] px-2 py-1.5 font-mono text-xs text-[#F1F3F9] sm:col-span-2"
              />
              <input
                type="time"
                value={constraintEnd}
                onChange={(e) => setConstraintEnd(e.target.value)}
                className="rounded-lg border border-[#232838] bg-[#0B0D12] px-2 py-1.5 font-mono text-xs text-[#F1F3F9] sm:col-span-2"
              />
              <button
                onClick={() => void handleAddQuickConstraint()}
                className="rounded-lg bg-[#181C28] px-3 py-1.5 text-xs font-medium text-[#F1F3F9] hover:bg-[#232838] sm:col-span-2"
              >
                Save
              </button>
            </div>
            {(profile?.fixedConstraints?.length || 0) > 0 && (
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-[#9CA4BA]">
                {profile!.fixedConstraints!.map((c) => (
                  <span key={c.id} className="inline-flex items-center gap-1.5">
                    <span className="text-[#F1F3F9]">{c.label}</span>
                    <span className="font-mono text-[#6E7790]">
                      {c.startTime}–{c.endTime}
                    </span>
                    <button
                      onClick={() =>
                        void saveProfile({
                          fixedConstraints: profile!.fixedConstraints!.filter((x) => x.id !== c.id),
                        })
                      }
                      className="text-[#6E7790] hover:text-red-400"
                      aria-label={`Delete ${c.label}`}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Manual Block Add Form */}
        {showAddBlock && (
          <form onSubmit={(e) => void handleAddManualBlock(e)} className="mt-4 grid grid-cols-1 gap-2 border-t border-[#232838] pt-4 sm:grid-cols-12">
            <input
              value={blockTitle}
              onChange={(e) => setBlockTitle(e.target.value)}
              placeholder="Block title"
              required
              className="rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-xs text-[#F1F3F9] sm:col-span-4"
            />
            <input
              type="time"
              value={blockStart}
              onChange={(e) => setBlockStart(e.target.value)}
              className="rounded-lg border border-[#232838] bg-[#0B0D12] px-2 py-2 font-mono text-xs text-[#F1F3F9] sm:col-span-2"
            />
            <input
              type="time"
              value={blockEnd}
              onChange={(e) => setBlockEnd(e.target.value)}
              className="rounded-lg border border-[#232838] bg-[#0B0D12] px-2 py-2 font-mono text-xs text-[#F1F3F9] sm:col-span-2"
            />
            <select
              value={blockType}
              onChange={(e) => setBlockType(e.target.value as ScheduleBlockType)}
              className="rounded-lg border border-[#232838] bg-[#0B0D12] px-2 py-2 text-xs text-[#F1F3F9] sm:col-span-2"
            >
              <option value="focus">Deep Focus</option>
              <option value="career">Career</option>
              <option value="recovery">Recovery</option>
              <option value="fixed">Fixed</option>
              <option value="meal">Meal</option>
              <option value="break">Break</option>
            </select>
            <select
              value={blockPriority}
              onChange={(e) => setBlockPriority(e.target.value as TaskPriority)}
              className="rounded-lg border border-[#232838] bg-[#0B0D12] px-2 py-2 text-xs text-[#F1F3F9] sm:col-span-2"
            >
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
            <input
              value={blockOutput}
              onChange={(e) => setBlockOutput(e.target.value)}
              placeholder="Expected verifiable output..."
              className="rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-xs text-[#F1F3F9] sm:col-span-10"
            />
            <button
              type="submit"
              className="rounded-lg bg-indigo-500 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-400 sm:col-span-2"
            >
              Add
            </button>
          </form>
        )}
      </div>

      {/* Strategy Summary Strip */}
      {schedule?.summary && (
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#232838] bg-[#12151E] p-5 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <p className="text-xs font-medium text-indigo-400">
              AI Scheduling Strategy · {formatDateReadable(selectedDate)}
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-[#F1F3F9]">{schedule.summary}</p>
          </div>
          <div className="flex shrink-0 items-center gap-6 border-t border-[#232838] pt-3 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
            <div>
              <span className="block font-mono text-lg font-semibold tabular-nums text-[#F1F3F9]">
                {minutesToDuration(schedule.focusMinutesPlanned || 0)}
              </span>
              <span className="text-[11px] text-[#6E7790]">focus planned</span>
            </div>
            <div>
              <span className="block font-mono text-lg font-semibold tabular-nums text-[#F1F3F9]">
                {completedCount}/{blocks.length}
              </span>
              <span className="text-[11px] text-[#6E7790]">completed</span>
            </div>
          </div>
        </div>
      )}

      {/* Itinerary Timeline */}
      {loadingDate ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl border border-[#232838] bg-[#12151E]" />
          ))}
        </div>
      ) : blocks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#232838] bg-[#12151E] px-6 py-16 text-center">
          <CalendarClock className="mx-auto h-8 w-8 text-[#6E7790]" />
          <h2 className="mt-4 font-display text-lg font-semibold text-[#F1F3F9]">
            No itinerary built for {formatDateReadable(selectedDate)}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[#9CA4BA]">
            Click Generate AI Timetable to build a realistic chronological plan around your fixed
            constraints, meals, protected sleep ({profile?.sleepStart || '23:00'}–{profile?.sleepEnd || '07:00'}),
            and open tasks—complete with explicit reasoning for every slot.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button
              onClick={() => void handleGenerateTimetable()}
              disabled={generating}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-500 px-5 py-2.5 text-xs font-medium text-white hover:bg-indigo-400"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {generating ? 'Generating...' : 'Generate AI Timetable'}
            </button>
            {openTasksCount === 0 && (
              <button
                onClick={() => setActiveSection('tasks')}
                className="rounded-lg border border-[#232838] bg-[#0B0D12] px-4 py-2.5 text-xs font-medium text-[#F1F3F9] hover:border-indigo-500/50"
              >
                Add Tasks First
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="divide-y divide-[#232838] overflow-hidden rounded-2xl border border-[#232838] bg-[#12151E]">
          {blocks.map((block) => {
            const duration = Math.max(0, timeToMinutes(block.endTime) - timeToMinutes(block.startTime));
            const statusColor =
              block.status === 'Completed'
                ? 'text-emerald-400'
                : block.status === 'Missed'
                  ? 'text-red-400'
                  : block.status === 'In Progress'
                    ? 'text-indigo-400'
                    : block.status === 'Rescheduled'
                      ? 'text-amber-400'
                      : 'text-[#6E7790]';

            return (
              <div
                key={block.id}
                className={`p-5 transition-colors hover:bg-[#151924] ${
                  block.status === 'Completed' ? 'opacity-75' : ''
                }`}
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:gap-6">
                    {/* Time Column */}
                    <div className="w-32 shrink-0">
                      <p className="font-mono text-sm font-semibold tabular-nums text-[#F1F3F9]">
                        {formatTimeDisplay(block.startTime)}
                      </p>
                      <p className="mt-0.5 font-mono text-xs tabular-nums text-[#6E7790]">
                        to {formatTimeDisplay(block.endTime)}
                        {duration > 0 ? ` · ${minutesToDuration(duration)}` : ''}
                      </p>
                    </div>

                    {/* Details + Reasoning */}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className={`font-medium ${BLOCK_TYPE_COLORS[block.type]}`}>
                          {BLOCK_TYPE_LABELS[block.type]}
                        </span>
                        <span className="text-[#525B72]">·</span>
                        <span className="text-[#9CA4BA]">{block.priority}</span>
                        <span className="text-[#525B72]">·</span>
                        <span className={`font-medium ${statusColor}`}>{block.status}</span>
                      </div>

                      <h3 className="mt-1 font-display text-base font-semibold text-[#F1F3F9]">
                        {block.title}
                      </h3>

                      <p className="mt-1.5 text-xs leading-relaxed text-[#9CA4BA]">
                        <span className="font-medium text-[#CBD2E4]">Expected output:</span>{' '}
                        {block.expectedOutput}
                      </p>

                      <p className="mt-1.5 text-xs leading-relaxed text-[#6E7790]">
                        <span className="font-medium text-indigo-400">Why this slot:</span>{' '}
                        {block.reasoning}
                      </p>

                      {block.missClassification && (
                        <div className="mt-2.5 rounded-lg border border-red-500/30 bg-red-500/5 px-3 py-2 text-xs text-red-200">
                          <span className="font-medium">Miss classified: {block.missClassification}.</span>{' '}
                          {block.mentorFeedback}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Status Controls */}
                  {block.type !== 'sleep' && (
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => void updateBlockStatus(block, 'In Progress')}
                        className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                          block.status === 'In Progress'
                            ? 'border-indigo-500/60 bg-indigo-500/20 text-indigo-200'
                            : 'border-[#232838] bg-[#0B0D12] text-[#9CA4BA] hover:text-[#F1F3F9]'
                        }`}
                      >
                        <Clock className="mr-1 inline h-3 w-3" />
                        Start
                      </button>
                      <button
                        onClick={() => void updateBlockStatus(block, 'Completed')}
                        className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                          block.status === 'Completed'
                            ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200'
                            : 'border-[#232838] bg-[#0B0D12] text-[#9CA4BA] hover:text-emerald-300'
                        }`}
                      >
                        <Check className="mr-1 inline h-3 w-3" />
                        Done
                      </button>
                      <button
                        onClick={() => void updateBlockStatus(block, 'Missed')}
                        className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                          block.status === 'Missed'
                            ? 'border-red-500/60 bg-red-500/20 text-red-200'
                            : 'border-[#232838] bg-[#0B0D12] text-[#9CA4BA] hover:text-red-300'
                        }`}
                      >
                        <AlertTriangle className="mr-1 inline h-3 w-3" />
                        Missed
                      </button>
                      <button
                        onClick={() => void updateBlockStatus(block, 'Rescheduled')}
                        className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                          block.status === 'Rescheduled'
                            ? 'border-amber-500/60 bg-amber-500/20 text-amber-200'
                            : 'border-[#232838] bg-[#0B0D12] text-[#9CA4BA] hover:text-amber-300'
                        }`}
                      >
                        <RotateCcw className="mr-1 inline h-3 w-3" />
                        Moved
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Missed Block Recovery Modal */}
      {recoveryTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-t-3xl border border-[#232838] bg-[#12151E] p-6 sm:rounded-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-amber-400">Missed block recovery</p>
                <h2 className="mt-1 font-display text-lg font-semibold text-[#F1F3F9]">
                  {recoveryTarget.title}
                </h2>
                <p className="font-mono text-xs tabular-nums text-[#6E7790]">
                  {formatTimeDisplay(recoveryTarget.startTime)} – {formatTimeDisplay(recoveryTarget.endTime)}
                </p>
              </div>
              <button
                onClick={() => {
                  setRecoveryTarget(null);
                  setRecoveryResult(null);
                }}
                className="rounded-lg p-1.5 text-[#9CA4BA] hover:bg-[#181C28]"
                aria-label="Close recovery modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!recoveryResult ? (
              <form onSubmit={(e) => void submitMissedBlockEvaluation(e)} className="mt-5 space-y-4">
                <label className="block">
                  <span className="text-xs font-medium text-[#F1F3F9]">
                    What actually happened?
                  </span>
                  <span className="mt-0.5 block text-xs text-[#6E7790]">
                    Be honest. Your mentor compares this against history to separate emergencies from avoidance.
                  </span>
                  <textarea
                    rows={4}
                    value={missReason}
                    onChange={(e) => setMissReason(e.target.value)}
                    placeholder="e.g., Got pulled into social media for 40 minutes, or had an unexpected doctor visit..."
                    className="mt-2.5 w-full rounded-xl border border-[#232838] bg-[#0B0D12] p-3 text-sm text-[#F1F3F9] placeholder-[#525B72] focus:border-indigo-500 focus:outline-none"
                  />
                </label>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setRecoveryTarget(null)}
                    className="rounded-lg px-4 py-2 text-xs text-[#9CA4BA] hover:text-[#F1F3F9]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={evaluatingMiss}
                    className="rounded-lg bg-indigo-500 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-400 disabled:opacity-60"
                  >
                    {evaluatingMiss ? 'Analyzing...' : 'Evaluate & Plan Recovery'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="mt-5 space-y-4">
                <div className="rounded-xl border border-[#232838] bg-[#0B0D12] p-4">
                  <p className="text-xs font-medium text-amber-400">
                    Classification: {recoveryResult.classification}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-[#F1F3F9]">
                    {recoveryResult.mentorResponse}
                  </p>
                  <p className="mt-2 text-xs text-[#6E7790]">{recoveryResult.patternNote}</p>
                </div>

                <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-4">
                  <p className="text-xs font-medium text-indigo-300">Proposed safe recovery sprint</p>
                  <p className="mt-1 text-sm font-semibold text-[#F1F3F9]">
                    {recoveryResult.recoveryBlock.title}
                  </p>
                  <p className="mt-0.5 font-mono text-xs tabular-nums text-[#9CA4BA]">
                    {formatTimeDisplay(recoveryResult.recoveryBlock.startTime)} –{' '}
                    {formatTimeDisplay(recoveryResult.recoveryBlock.endTime)}
                  </p>
                  <p className="mt-2 text-xs text-[#9CA4BA]">
                    Output: {recoveryResult.recoveryBlock.expectedOutput}
                  </p>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => {
                      setRecoveryTarget(null);
                      setRecoveryResult(null);
                    }}
                    className="rounded-lg px-4 py-2 text-xs text-[#9CA4BA] hover:text-[#F1F3F9]"
                  >
                    Close
                  </button>
                  <button
                    onClick={() => void acceptRecoveryBlock()}
                    className="rounded-lg bg-indigo-500 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-400"
                  >
                    Add Recovery Sprint
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
