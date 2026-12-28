import React, { useEffect, useRef, useState } from 'react';
import { Send, Trash2 } from 'lucide-react';
import { useLifeOS } from '../../context/LifeOSContext';
import { apiStream } from '../../lib/api';

const TRIGGERS = ['Morning Briefing', 'Mid-day Check', 'Evening Review'] as const;

export const MentorChatModule: React.FC = () => {
  const {
    profile,
    chatMessages,
    saveChatMessage,
    clearChatHistory,
    buildLiveContextSummary,
    showToast,
  } = useLifeOS();

  const [input, setInput] = useState('');
  const [streamingText, setStreamingText] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages.length, streamingText]);

  const sendMessage = async (text: string, triggerType?: string) => {
    const clean = text.trim();
    if (!clean || isStreaming) return;

    setInput('');
    setIsStreaming(true);
    setStreamingText('');

    const history = chatMessages.slice(-16).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    try {
      await saveChatMessage('user', clean, triggerType);
      const finalReply = await apiStream(
        '/api/mentor/chat',
        {
          strictness: profile?.strictness || 'Strict',
          contextSummary: buildLiveContextSummary(),
          history,
          message: clean,
          triggerType,
        },
        (delta) => setStreamingText((prev) => prev + delta)
      );
      if (finalReply.trim()) {
        await saveChatMessage('assistant', finalReply, triggerType);
      }
      setStreamingText('');
    } catch (err) {
      setStreamingText('');
      showToast(err instanceof Error ? err.message : 'Mentor response failed.', 'error');
    } finally {
      setIsStreaming(false);
    }
  };

  return (
    <div className="flex h-[calc(100vh-140px)] flex-col gap-4 animate-settle lg:h-[calc(100vh-88px)]">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs text-[#9CA4BA]">
            {profile?.strictness || 'Strict'} tone
            <span className="mx-2 text-[#525B72]">·</span>
            Grounded in live tasks, schedule & screen time
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-[#F1F3F9]">
            AI Mentor
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {TRIGGERS.map((t) => (
            <button
              key={t}
              onClick={() =>
                void sendMessage(`Run my ${t} based on my live tasks, schedule, and logs.`, t)
              }
              disabled={isStreaming}
              className="whitespace-nowrap shrink-0 rounded-lg border border-[#232838] bg-[#12151E] px-3 py-1.5 text-xs font-medium text-[#9CA4BA] transition-colors hover:border-indigo-500/60 hover:text-[#F1F3F9] disabled:opacity-50"
            >
              {t}
            </button>
          ))}
          {chatMessages.length > 0 && (
            <button
              onClick={() => void clearChatHistory()}
              className="rounded-lg border border-[#232838] bg-[#12151E] p-1.5 text-[#6E7790] hover:text-red-400"
              title="Clear conversation history"
              aria-label="Clear conversation history"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Messages Container */}
      <div className="flex-1 overflow-y-auto rounded-2xl border border-[#232838] bg-[#12151E] p-5 space-y-4">
        {chatMessages.length === 0 && !streamingText && (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <p className="font-display text-base font-semibold text-[#F1F3F9]">
              Start your accountability check-in
            </p>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#9CA4BA]">
              Your mentor sees your goals, deadlines, generated timetable, screen-time logs, and
              missed-block history. Trigger a briefing above or ask a direct question below.
            </p>
          </div>
        )}

        {chatMessages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-[72%] ${
                msg.role === 'user'
                  ? 'bg-indigo-500/20 text-[#F1F3F9] border border-indigo-500/30'
                  : 'bg-[#0B0D12] text-[#E2E6F0] border border-[#232838]'
              }`}
            >
              {msg.triggerType && (
                <span className="mb-1 block text-[11px] font-medium text-indigo-400">
                  {msg.triggerType}
                </span>
              )}
              <div className="whitespace-pre-wrap">{msg.content}</div>
            </div>
          </div>
        ))}

        {streamingText && (
          <div className="flex justify-start">
            <div className="max-w-[85%] rounded-2xl border border-[#232838] bg-[#0B0D12] px-4 py-3 text-sm leading-relaxed text-[#E2E6F0] sm:max-w-[72%]">
              <div className="whitespace-pre-wrap">{streamingText}</div>
            </div>
          </div>
        )}

        {isStreaming && !streamingText && (
          <div className="flex justify-start">
            <div className="rounded-2xl border border-[#232838] bg-[#0B0D12] px-4 py-3 text-xs text-[#6E7790]">
              Reviewing your live records...
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage(input);
        }}
        className="flex items-center gap-2 rounded-2xl border border-[#232838] bg-[#12151E] p-2.5"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Message your AI mentor..."
          disabled={isStreaming}
          className="flex-1 bg-transparent px-3 py-2 text-sm text-[#F1F3F9] placeholder-[#525B72] focus:outline-none"
        />
        <button
          type="submit"
          disabled={!input.trim() || isStreaming}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-500 px-4 text-xs font-medium text-white transition-colors hover:bg-indigo-400 disabled:opacity-40"
        >
          <Send className="h-3.5 w-3.5" />
          Send
        </button>
      </form>
    </div>
  );
};
