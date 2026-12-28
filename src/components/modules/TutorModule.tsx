import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Plus, Send, Trash2, Upload } from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { useLifeOS } from '../../context/LifeOSContext';
import { apiStream } from '../../lib/api';
import { makeId } from '../../lib/date';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import type { TutorMessage, TutorMode } from '../../types';

const TUTOR_MODES: TutorMode[] = [
  'Beginner Teaching',
  'Examination',
  'Viva',
  'Coding Practice',
  'Revision',
  'Mock Test',
];

export const TutorModule: React.FC = () => {
  const { user, subjects, saveSubject, deleteSubject, showToast } = useLifeOS();
  const uid = user?.uid || null;

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [showNewSubject, setShowNewSubject] = useState(false);
  const [newName, setNewName] = useState('');
  const [newWeak, setNewWeak] = useState('');
  const [newEval, setNewEval] = useState('');

  const [mode, setMode] = useState<TutorMode>('Beginner Teaching');
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [streamingText, setStreamingText] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [notesDraft, setNotesDraft] = useState('');
  const [showNotesEditor, setShowNotesEditor] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const selectedSubject = subjects.find((s) => s.id === selectedSubjectId) || subjects[0] || null;

  useEffect(() => {
    if (selectedSubject && selectedSubject.id !== selectedSubjectId) {
      setSelectedSubjectId(selectedSubject.id);
    }
  }, [selectedSubject, selectedSubjectId]);

  useEffect(() => {
    if (selectedSubject) {
      setNotesDraft(selectedSubject.notes || '');
      if (selectedSubject.preferredMode) setMode(selectedSubject.preferredMode);
    }
  }, [selectedSubject?.id]);

  // Subscribe to selected subject's tutor messages
  useEffect(() => {
    if (!uid || !selectedSubject?.id) {
      setMessages([]);
      return;
    }
    const path = `users/${uid}/subjects/${selectedSubject.id}/messages`;
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TutorMessage, 'id'>),
        }));
        list.sort((a, b) => {
          const ta = (a.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
          const tb = (b.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
          return ta - tb;
        });
        setMessages(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, path)
    );
    return unsub;
  }, [uid, selectedSubject?.id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, streamingText]);

  const createSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const id = await saveSubject({
      name: newName.trim(),
      masteryPercent: 0,
      weakTopics: newWeak.trim(),
      upcomingEval: newEval.trim(),
      notes: '',
      preferredMode: 'Beginner Teaching',
    });
    setSelectedSubjectId(id);
    setNewName('');
    setNewWeak('');
    setNewEval('');
    setShowNewSubject(false);
    showToast('Subject workspace created.', 'success');
  };

  const handleSaveNotes = async () => {
    if (!selectedSubject) return;
    await saveSubject(
      {
        name: selectedSubject.name,
        masteryPercent: selectedSubject.masteryPercent,
        weakTopics: selectedSubject.weakTopics,
        upcomingEval: selectedSubject.upcomingEval,
        notes: notesDraft.slice(0, 24000),
        preferredMode: mode,
      },
      selectedSubject.id
    );
    setShowNotesEditor(false);
    showToast('Subject notes saved.', 'success');
  };

  const handleFileUpload = async (file?: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      setNotesDraft((prev) => `${prev ? prev + '\n\n' : ''}${text}`.slice(0, 24000));
      setShowNotesEditor(true);
      showToast(`Loaded "${file.name}". Click Save Notes to persist.`, 'info');
    } catch {
      showToast('Please upload a plain text, markdown, or CSV syllabus file.', 'warning');
    }
  };

  const persistTutorMsg = async (role: 'user' | 'assistant', content: string) => {
    if (!uid || !selectedSubject) return;
    const id = makeId('tmsg');
    const path = `users/${uid}/subjects/${selectedSubject.id}/messages/${id}`;
    try {
      await setDoc(doc(db, path), {
        ownerId: uid,
        role,
        mode,
        content: content.slice(0, 12000),
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const sendTutorMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubject || !chatInput.trim() || isStreaming) return;
    const prompt = chatInput.trim();
    setChatInput('');
    setIsStreaming(true);
    setStreamingText('');

    const history = messages.slice(-14).map((m) => ({ role: m.role, content: m.content }));
    try {
      await persistTutorMsg('user', prompt);
      const reply = await apiStream(
        '/api/tutor/chat',
        {
          subjectName: selectedSubject.name,
          mode,
          weakTopics: selectedSubject.weakTopics || '',
          notes: selectedSubject.notes || '',
          history,
          message: prompt,
        },
        (delta) => setStreamingText((prev) => prev + delta)
      );
      if (reply.trim()) {
        await persistTutorMsg('assistant', reply);
      }
      setStreamingText('');
    } catch (err) {
      setStreamingText('');
      showToast(err instanceof Error ? err.message : 'Tutor request failed.', 'error');
    } finally {
      setIsStreaming(false);
    }
  };

  return (
    <div className="space-y-6 animate-settle">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs text-[#9CA4BA]">
            6 teaching modes · Step-by-step · Check-for-understanding every turn
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-[#F1F3F9]">
            Personal AI Tutor
          </h1>
        </div>
        <button
          onClick={() => setShowNewSubject((v) => !v)}
          className="inline-flex items-center gap-2 self-start rounded-lg bg-indigo-500 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-400 sm:self-auto"
        >
          <Plus className="h-3.5 w-3.5" />
          New Subject
        </button>
      </div>

      {showNewSubject && (
        <form
          onSubmit={(e) => void createSubject(e)}
          className="grid grid-cols-1 gap-3 rounded-2xl border border-[#232838] bg-[#12151E] p-5 sm:grid-cols-3"
        >
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Subject name (e.g., Operating Systems)"
            required
            className="rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-sm text-[#F1F3F9]"
          />
          <input
            value={newWeak}
            onChange={(e) => setNewWeak(e.target.value)}
            placeholder="Weak topics (optional)"
            className="rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-sm text-[#F1F3F9]"
          />
          <div className="flex gap-2">
            <input
              value={newEval}
              onChange={(e) => setNewEval(e.target.value)}
              placeholder="Upcoming exam/eval"
              className="flex-1 rounded-lg border border-[#232838] bg-[#0B0D12] px-3 py-2 text-sm text-[#F1F3F9]"
            />
            <button
              type="submit"
              className="rounded-lg bg-indigo-500 px-4 py-2 text-xs font-medium text-white"
            >
              Add
            </button>
          </div>
        </form>
      )}

      {subjects.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#232838] bg-[#12151E] px-6 py-16 text-center">
          <BookOpen className="mx-auto h-8 w-8 text-[#6E7790]" />
          <h2 className="mt-4 font-display text-lg font-semibold text-[#F1F3F9]">
            Create your first subject workspace
          </h2>
          <p className="mx-auto mt-2 max-w-md text-xs text-[#9CA4BA]">
            Add your syllabus or pasted lecture notes, track mastery percentage, and learn across
            six structured modes.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Subject List Sidebar */}
          <div className="space-y-2 lg:col-span-4">
            {subjects.map((subj) => {
              const active = subj.id === selectedSubject?.id;
              return (
                <div
                  key={subj.id}
                  onClick={() => setSelectedSubjectId(subj.id)}
                  className={`cursor-pointer rounded-2xl border p-4 transition-colors ${
                    active
                      ? 'border-indigo-500/60 bg-[#181C28]'
                      : 'border-[#232838] bg-[#12151E] hover:border-[#353C54]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-sm font-semibold text-[#F1F3F9]">
                        {subj.name}
                      </h3>
                      {subj.upcomingEval && (
                        <p className="mt-0.5 text-[11px] text-[#9CA4BA]">Eval: {subj.upcomingEval}</p>
                      )}
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        void deleteSubject(subj.id);
                      }}
                      className="text-[#6E7790] hover:text-red-400"
                      aria-label={`Delete ${subj.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-3">
                    <div className="flex items-center justify-between text-[11px] text-[#9CA4BA]">
                      <span>Mastery</span>
                      <span className="font-mono tabular-nums">{subj.masteryPercent}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={subj.masteryPercent}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        void saveSubject(
                          {
                            name: subj.name,
                            masteryPercent: Number(e.target.value),
                            weakTopics: subj.weakTopics,
                            upcomingEval: subj.upcomingEval,
                            notes: subj.notes,
                            preferredMode: subj.preferredMode,
                          },
                          subj.id
                        )
                      }
                      className="mt-1 w-full accent-indigo-500"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Active Tutor Workspace */}
          {selectedSubject && (
            <div className="flex h-[580px] flex-col overflow-hidden rounded-2xl border border-[#232838] bg-[#12151E] lg:col-span-8">
              {/* Mode selector + notes toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#232838] bg-[#0D1017] px-4 py-3">
                <div className="flex gap-1 overflow-x-auto">
                  {TUTOR_MODES.map((m) => (
                    <button
                      key={m}
                      onClick={() => setMode(m)}
                      className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        mode === m
                          ? 'bg-indigo-500/20 text-indigo-300'
                          : 'text-[#6E7790] hover:text-[#F1F3F9]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".txt,.md,.csv"
                    onChange={(e) => void handleFileUpload(e.target.files?.[0])}
                    className="hidden"
                  />
                  <button
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-md border border-[#232838] px-2 py-1 text-[11px] text-[#9CA4BA] hover:text-[#F1F3F9]"
                  >
                    <Upload className="h-3 w-3" />
                    Import Notes
                  </button>
                  <button
                    onClick={() => setShowNotesEditor((v) => !v)}
                    className="rounded-md border border-[#232838] px-2 py-1 text-[11px] text-[#9CA4BA] hover:text-[#F1F3F9]"
                  >
                    {showNotesEditor ? 'Close Notes' : 'Notes'}
                  </button>
                </div>
              </div>

              {showNotesEditor ? (
                <div className="flex flex-1 flex-col gap-3 p-4">
                  <textarea
                    value={notesDraft}
                    onChange={(e) => setNotesDraft(e.target.value)}
                    placeholder="Paste syllabus, lecture notes, formulas, or reading summaries here..."
                    className="flex-1 rounded-xl border border-[#232838] bg-[#0B0D12] p-3.5 text-xs leading-relaxed text-[#F1F3F9]"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      onClick={() => setShowNotesEditor(false)}
                      className="rounded-lg px-3 py-1.5 text-xs text-[#9CA4BA]"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => void handleSaveNotes()}
                      className="rounded-lg bg-indigo-500 px-4 py-1.5 text-xs font-medium text-white"
                    >
                      Save Notes
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex-1 overflow-y-auto p-4 space-y-3">
                    {messages.length === 0 && !streamingText && (
                      <div className="flex h-full flex-col items-center justify-center text-center">
                        <p className="text-sm font-medium text-[#F1F3F9]">
                          {selectedSubject.name} · {mode}
                        </p>
                        <p className="mt-1 max-w-sm text-xs text-[#6E7790]">
                          Ask any concept, paste a problem, or request a mock question. Every turn ends
                          with a check-for-understanding question.
                        </p>
                      </div>
                    )}
                    {messages.map((m) => (
                      <div
                        key={m.id}
                        className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                            m.role === 'user'
                              ? 'border border-indigo-500/30 bg-indigo-500/20 text-[#F1F3F9]'
                              : 'border border-[#232838] bg-[#0B0D12] text-[#E2E6F0]'
                          }`}
                        >
                          <span className="mb-1 block text-[10px] font-medium text-[#6E7790]">
                            {m.mode}
                          </span>
                          <div className="whitespace-pre-wrap">{m.content}</div>
                        </div>
                      </div>
                    ))}
                    {streamingText && (
                      <div className="flex justify-start">
                        <div className="max-w-[85%] rounded-2xl border border-[#232838] bg-[#0B0D12] px-4 py-2.5 text-sm leading-relaxed text-[#E2E6F0]">
                          <div className="whitespace-pre-wrap">{streamingText}</div>
                        </div>
                      </div>
                    )}
                    <div ref={endRef} />
                  </div>

                  <form
                    onSubmit={(e) => void sendTutorMessage(e)}
                    className="flex items-center gap-2 border-t border-[#232838] bg-[#0D1017] p-3"
                  >
                    <input
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder={`Ask in ${mode} mode...`}
                      disabled={isStreaming}
                      className="flex-1 bg-transparent px-2 py-1.5 text-sm text-[#F1F3F9] placeholder-[#525B72] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!chatInput.trim() || isStreaming}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-500 px-3.5 text-xs font-medium text-white disabled:opacity-40"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Send
                    </button>
                  </form>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
