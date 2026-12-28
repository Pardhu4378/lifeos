import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { EvidenceModal } from '../EvidenceModal';
import { useLifeOS } from '../../context/LifeOSContext';
import { apiPost } from '../../lib/api';
import { getTodayKey, isOverdue, makeId, minutesToDuration } from '../../lib/date';
import type { Task, TaskCategory, TaskDifficulty, TaskMilestone, TaskPriority } from '../../types';

type FilterTab = 'All' | TaskCategory | 'Overdue' | 'Completed';

const FILTER_TABS: FilterTab[] = [
  'All',
  'Academic',
  'Assignments',
  'Labs',
  'Exams',
  'Projects',
  'Career',
  'Overdue',
  'Completed',
];

export const TasksModule: React.FC = () => {
  const {
    profile,
    tasks,
    evaluatingTaskIds,
    createTask,
    updateTask,
    deleteTask,
    showToast,
  } = useLifeOS();

  const [filter, setFilter] = useState<FilterTab>('All');
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [evidenceTask, setEvidenceTask] = useState<Task | null>(null);

  // Natural-language AI breakdown
  const [nlInput, setNlInput] = useState('');
  const [breakingDown, setBreakingDown] = useState(false);

  // Manual create modal/form toggle
  const [showManual, setShowManual] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<TaskCategory>('Academic');
  const [priority, setPriority] = useState<TaskPriority>('High');
  const [difficulty, setDifficulty] = useState<TaskDifficulty>('Moderate');
  const [dueDate, setDueDate] = useState('');
  const [estimatedMinutes, setEstimatedMinutes] = useState(60);
  const [proofRequirement, setProofRequirement] = useState('');

  const handleBreakdown = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nlInput.trim().length < 5) {
      showToast('Describe your upcoming exam, lab, or project deadline first.', 'warning');
      return;
    }
    setBreakingDown(true);
    try {
      const res = await apiPost<{
        title: string;
        description: string;
        category: TaskCategory;
        priority: TaskPriority;
        difficulty: TaskDifficulty;
        dueDate?: string;
        estimatedMinutes: number;
        proofRequirement: string;
        followUpQuestions: string[];
        milestones: Array<{ title: string; estimatedMinutes: number; phase: TaskMilestone['phase'] }>;
      }>('/api/tasks/breakdown', {
        strictness: profile?.strictness || 'Strict',
        rawInput: nlInput.trim(),
        todayDate: getTodayKey(),
        userContext: `Field: ${profile?.field || ''}, Timeline: ${profile?.timeline || ''}`,
      });

      const createdId = await createTask({
        title: res.title,
        description: res.description,
        category: res.category,
        priority: res.priority,
        status: 'Not Started',
        difficulty: res.difficulty,
        preparationLevel: 0,
        dueDate: res.dueDate || undefined,
        estimatedMinutes: Math.max(15, Math.round(res.estimatedMinutes || 60)),
        proofRequirement: res.proofRequirement,
        followUpQuestions: res.followUpQuestions?.slice(0, 6) || [],
        milestones: (res.milestones || []).slice(0, 20).map((m) => ({
          id: makeId('ms'),
          title: m.title,
          estimatedMinutes: m.estimatedMinutes,
          phase: m.phase,
          completed: false,
        })),
      });

      setNlInput('');
      setExpandedTaskId(createdId);
      showToast('Task broken down with milestones and proof requirement.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Breakdown failed.', 'error');
    } finally {
      setBreakingDown(false);
    }
  };

  const handleManualCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await createTask({
      title: title.trim(),
      description: description.trim() || undefined,
      category,
      priority,
      status: 'Not Started',
      difficulty,
      preparationLevel: 0,
      dueDate: dueDate || undefined,
      estimatedMinutes: Math.max(5, estimatedMinutes),
      proofRequirement: proofRequirement.trim() || 'Screenshot, code snippet, or concise reflection proving completion.',
    });
    setTitle('');
    setDescription('');
    setDueDate('');
    setProofRequirement('');
    setShowManual(false);
    showToast('Task added.', 'success');
  };

  const toggleMilestone = async (task: Task, milestoneId: string) => {
    const next = (task.milestones || []).map((m) =>
      m.id === milestoneId ? { ...m, completed: !m.completed } : m
    );
    const done = next.filter((m) => m.completed).length;
    const prep = next.length > 0 ? Math.round((done / next.length) * 100) : task.preparationLevel || 0;
    await updateTask(task.id, {
      milestones: next,
      preparationLevel: prep,
      status: task.status === 'Not Started' && done > 0 ? 'In Progress' : task.status,
    });
  };

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (filter === 'All') return true;
      if (filter === 'Completed') return t.status === 'Completed';
      if (filter === 'Overdue') return isOverdue(t.dueDate, t.status);
      return t.category === filter;
    });
  }, [tasks, filter]);

  return (
    <div className="space-y-6 animate-settle">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs text-[#9CA4BA]">
            {tasks.filter((t) => t.status !== 'Completed').length} open
            <span className="mx-2 text-[#525B72]">·</span>
            {tasks.filter((t) => t.status === 'Completed').length} completed
            <span className="mx-2 text-[#525B72]">·</span>
            Evidence required before completion
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-[#F1F3F9]">
            Tasks & Deadlines
          </h1>
        </div>
        <button
          onClick={() => setShowManual((v) => !v)}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-[#232838] bg-[#12151E] px-4 py-2 text-xs font-medium text-[#F1F3F9] hover:border-indigo-500/60 sm:self-auto"
        >
          <Plus className="h-3.5 w-3.5 text-indigo-400" />
          New Manual Task
        </button>
      </div>

      {/* Natural Language AI Task Breakdown */}
      <form
        onSubmit={(e) => void handleBreakdown(e)}
        className="rounded-2xl border border-[#232838] bg-[#12151E] p-5"
      >
        <label className="block text-xs font-medium text-[#F1F3F9]">
          Natural-language task breakdown
        </label>
        <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
          <input
            value={nlInput}
            onChange={(e) => setNlInput(e.target.value)}
            placeholder="e.g., Operating Systems midterm in 5 days covering deadlocks, scheduling, and paging..."
            className="flex-1 rounded-lg border border-[#232838] bg-[#0B0D12] px-3.5 py-2.5 text-sm text-[#F1F3F9] placeholder-[#525B72] focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={breakingDown}
            className="inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-indigo-500 px-4 py-2.5 text-xs font-medium text-white hover:bg-indigo-400 disabled:opacity-60"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {breakingDown ? 'Breaking down...' : 'Break Down with AI'}
          </button>
        </div>
      </form>

      {/* Manual Task Form */}
      {showManual && (
        <form
          onSubmit={(e) => void handleManualCreate(e)}
          className="space-y-4 rounded-2xl border border-[#232838] bg-[#12151E] p-5"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Task title"
              required
              className="rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-sm text-[#F1F3F9] sm:col-span-2"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as TaskCategory)}
              className="rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-xs text-[#F1F3F9]"
            >
              {(['Academic', 'Assignments', 'Labs', 'Exams', 'Projects', 'Career'] as TaskCategory[]).map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className="rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-xs text-[#F1F3F9]"
            >
              {(['Critical', 'High', 'Medium', 'Low'] as TaskPriority[]).map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 font-mono text-xs text-[#F1F3F9]"
            />
            <input
              type="number"
              min={5}
              max={12000}
              value={estimatedMinutes}
              onChange={(e) => setEstimatedMinutes(Number(e.target.value) || 60)}
              placeholder="Estimated min"
              className="rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 font-mono text-xs tabular-nums text-[#F1F3F9]"
            />
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as TaskDifficulty)}
              className="rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-xs text-[#F1F3F9]"
            >
              {(['Easy', 'Moderate', 'Hard', 'Intense'] as TaskDifficulty[]).map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
            <input
              value={proofRequirement}
              onChange={(e) => setProofRequirement(e.target.value)}
              placeholder="Proof required (optional)"
              className="rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-xs text-[#F1F3F9]"
            />
          </div>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Additional details or acceptance criteria..."
            className="w-full rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-xs text-[#F1F3F9]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowManual(false)}
              className="rounded-lg px-4 py-2 text-xs text-[#9CA4BA]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-indigo-500 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-400"
            >
              Create Task
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="flex gap-1 overflow-x-auto pb-1">
        {FILTER_TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => setFilter(tab)}
            className={`whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              filter === tab
                ? 'bg-[#181C28] text-[#F1F3F9]'
                : 'text-[#6E7790] hover:text-[#F1F3F9]'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Tasks List */}
      {filteredTasks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#232838] bg-[#12151E] px-6 py-14 text-center">
          <p className="text-sm text-[#9CA4BA]">No tasks in {filter}.</p>
          <p className="mt-1 text-xs text-[#6E7790]">
            Paste a deadline above for an AI breakdown, or create a manual task.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#232838] overflow-hidden rounded-2xl border border-[#232838] bg-[#12151E]">
          {filteredTasks.map((task) => {
            const overdue = isOverdue(task.dueDate, task.status);
            const expanded = expandedTaskId === task.id;
            const evaluating = evaluatingTaskIds.includes(task.id);
            const verdict = task.evidence?.aiVerdict;

            return (
              <div key={task.id} className="p-5">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className="text-[#9CA4BA]">{task.category}</span>
                      <span className="text-[#525B72]">·</span>
                      <span
                        className={
                          task.priority === 'Critical'
                            ? 'text-red-400'
                            : task.priority === 'High'
                              ? 'text-amber-400'
                              : 'text-[#9CA4BA]'
                        }
                      >
                        {task.priority}
                      </span>
                      <span className="text-[#525B72]">·</span>
                      <span className="font-mono tabular-nums text-[#6E7790]">
                        {minutesToDuration(task.estimatedMinutes)}
                      </span>
                      {task.dueDate && (
                        <>
                          <span className="text-[#525B72]">·</span>
                          <span
                            className={`font-mono tabular-nums ${
                              overdue ? 'text-red-400 font-medium' : 'text-[#9CA4BA]'
                            }`}
                          >
                            {overdue ? `Overdue (${task.dueDate})` : `Due ${task.dueDate}`}
                          </span>
                        </>
                      )}
                      {verdict && (
                        <>
                          <span className="text-[#525B72]">·</span>
                          <span
                            className={`font-medium ${
                              evaluating || verdict === 'Pending'
                                ? 'text-indigo-400'
                                : verdict === 'Verified'
                                  ? 'text-emerald-400'
                                  : verdict === 'Needs Improvement'
                                    ? 'text-amber-400'
                                    : 'text-red-400'
                            }`}
                          >
                            {evaluating ? 'Auditing proof...' : `Proof: ${verdict}${task.evidence?.aiScore !== undefined ? ` (${task.evidence.aiScore}/100)` : ''}`}
                          </span>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedTaskId(expanded ? null : task.id)}
                      className="mt-1 flex items-center gap-2 text-left"
                    >
                      <h3 className="font-display text-base font-semibold text-[#F1F3F9]">
                        {task.title}
                      </h3>
                      {expanded ? (
                        <ChevronUp className="h-4 w-4 text-[#6E7790]" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-[#6E7790]" />
                      )}
                    </button>

                    {task.description && (
                      <p className="mt-1 text-xs leading-relaxed text-[#9CA4BA]">{task.description}</p>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {task.status !== 'Completed' ? (
                      <>
                        {task.status === 'Not Started' && (
                          <button
                            onClick={() => void updateTask(task.id, { status: 'In Progress' })}
                            className="rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-1.5 text-xs font-medium text-[#9CA4BA] hover:text-[#F1F3F9]"
                          >
                            Start
                          </button>
                        )}
                        <button
                          onClick={() => setEvidenceTask(task)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-400"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Complete with Proof
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() => setEvidenceTask(task)}
                          className="rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-1.5 text-xs font-medium text-[#F1F3F9] hover:border-indigo-500/50"
                        >
                          Update Proof
                        </button>
                        <button
                          onClick={() => void updateTask(task.id, { status: 'In Progress' })}
                          className="rounded-lg border border-[#232838] bg-[#0B0D12] px-2.5 py-1.5 text-xs text-[#9CA4BA] hover:text-[#F1F3F9]"
                          title="Reopen task"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                    <button
                      onClick={() => void deleteTask(task.id)}
                      className="rounded-lg p-1.5 text-[#6E7790] hover:text-red-400"
                      aria-label={`Delete ${task.title}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Expanded Milestones, Follow-up Questions & Evidence Audit */}
                {expanded && (
                  <div className="mt-4 space-y-4 border-t border-[#232838] pt-4">
                    {task.proofRequirement && (
                      <p className="text-xs text-[#9CA4BA]">
                        <span className="font-medium text-[#F1F3F9]">Proof requirement:</span>{' '}
                        {task.proofRequirement}
                      </p>
                    )}

                    {(task.milestones?.length || 0) > 0 && (
                      <div>
                        <p className="text-xs font-medium text-[#F1F3F9]">Ordered milestones</p>
                        <ul className="mt-2 space-y-1.5">
                          {task.milestones!.map((m) => (
                            <li key={m.id}>
                              <button
                                onClick={() => void toggleMilestone(task, m.id)}
                                className="flex w-full items-center justify-between gap-3 rounded-lg bg-[#0B0D12] px-3 py-2 text-left text-xs transition-colors hover:bg-[#151924]"
                              >
                                <span className="flex items-center gap-2.5">
                                  <CheckCircle2
                                    className={`h-4 w-4 shrink-0 ${
                                      m.completed ? 'text-emerald-400' : 'text-[#525B72]'
                                    }`}
                                  />
                                  <span className={m.completed ? 'text-[#6E7790] line-through' : 'text-[#F1F3F9]'}>
                                    {m.title}
                                  </span>
                                </span>
                                <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#6E7790]">
                                  {m.phase ? `${m.phase} · ` : ''}
                                  {m.estimatedMinutes}m
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {(task.followUpQuestions?.length || 0) > 0 && (
                      <div>
                        <p className="text-xs font-medium text-[#9CA4BA]">Questions to clarify</p>
                        <ul className="mt-1.5 space-y-1 text-xs text-[#6E7790]">
                          {task.followUpQuestions!.map((q, i) => (
                            <li key={i}>• {q}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {task.evidence && (
                      <div className="rounded-xl border border-[#232838] bg-[#0B0D12] p-4 space-y-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[#F1F3F9]">
                            Submitted Evidence & AI Mentor Audit
                          </span>
                          <span
                            className={`font-medium ${
                              task.evidence.aiVerdict === 'Verified'
                                ? 'text-emerald-400'
                                : task.evidence.aiVerdict === 'Needs Improvement'
                                  ? 'text-amber-400'
                                  : task.evidence.aiVerdict === 'Weak Evidence'
                                    ? 'text-red-400'
                                    : 'text-indigo-400'
                            }`}
                          >
                            {task.evidence.aiVerdict}
                            {task.evidence.aiScore !== undefined ? ` · ${task.evidence.aiScore}/100` : ''}
                          </span>
                        </div>

                        {task.evidence.screenshotDataUrl && (
                          <img
                            src={task.evidence.screenshotDataUrl}
                            alt="Submitted proof screenshot"
                            className="max-h-48 rounded-lg border border-[#232838] object-contain"
                          />
                        )}
                        {task.evidence.reflectionSummary && (
                          <p className="text-xs leading-relaxed text-[#9CA4BA]">
                            {task.evidence.reflectionSummary}
                          </p>
                        )}
                        {task.evidence.codeSnippet && (
                          <pre className="overflow-x-auto rounded-lg border border-[#232838] bg-[#0D1017] p-3 font-mono text-[11px] text-[#CBD2E4]">
                            {task.evidence.codeSnippet}
                          </pre>
                        )}
                        {task.evidence.aiCritique && (
                          <div className="border-t border-[#232838] pt-3 text-xs space-y-1.5">
                            <p className="text-[#F1F3F9]">
                              <span className="font-medium text-indigo-400">Mentor critique:</span>{' '}
                              {task.evidence.aiCritique}
                            </p>
                            {task.evidence.aiNextAction && (
                              <p className="text-[#9CA4BA]">
                                <span className="font-medium text-amber-400">Next action:</span>{' '}
                                {task.evidence.aiNextAction}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {evidenceTask && (
        <EvidenceModal task={evidenceTask} onClose={() => setEvidenceTask(null)} />
      )}
    </div>
  );
};
