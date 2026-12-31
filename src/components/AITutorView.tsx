import { useEffect, useRef, useState } from 'react';
import { Send, Sparkles, Trash2 } from 'lucide-react';
import type { TranslationStrings } from '../i18n/translations.ts';
import { apiFetch } from '../lib/apiClient.ts';
import type { Language, Subject } from '../shared/types.ts';
import { LanguageSelector } from './LanguageSelector.tsx';
import { Button, Card, ErrorBanner, Input, SectionHeader, Select } from './ui/index.ts';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface AITutorViewProps {
  lang: Language;
  t: TranslationStrings;
  subjects: Subject[];
  prefillPrompt?: { prompt: string; context: string; subject: string } | null;
  onClearPrefill?: () => void;
}

/** Safe lightweight markdown-like renderer (bold + bullet lines) without raw HTML injection. */
function FormattedAnswer({ text }: { text: string }) {
  const renderInline = (line: string) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={idx} className="font-semibold text-[var(--text-primary)]">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith('`') && part.endsWith('`')) {
        return (
          <code
            key={idx}
            className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[13px] text-[var(--text-accent)]"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      return <span key={idx}>{part}</span>;
    });
  };

  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-sm leading-relaxed">
      {lines.map((raw, i) => {
        const line = raw.trim();
        if (!line) return <div key={i} className="h-1.5" />;
        if (/^[-*•]\s+/.test(line)) {
          return (
            <div key={i} className="flex gap-2 pl-1">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--text-accent)]" aria-hidden="true" />
              <p className="flex-1">{renderInline(line.replace(/^[-*•]\s+/, ''))}</p>
            </div>
          );
        }
        return <p key={i}>{renderInline(line)}</p>;
      })}
    </div>
  );
}

export function AITutorView({
  lang,
  t,
  subjects,
  prefillPrompt,
  onClearPrefill,
}: AITutorViewProps) {
  const [tutorLang, setTutorLang] = useState<Language>(lang);
  const [subject, setSubject] = useState('Mathematics');
  const [input, setInput] = useState('');
  const [contextNote, setContextNote] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (prefillPrompt) {
      setInput(prefillPrompt.prompt);
      setContextNote(prefillPrompt.context);
      setSubject(prefillPrompt.subject);
      onClearPrefill?.();
    }
  }, [prefillPrompt, onClearPrefill]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, loading]);

  const sendMessage = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;
    setErrorMsg(null);
    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text: trimmed };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const res = await apiFetch('/api/ai/tutor', {
        method: 'POST',
        body: JSON.stringify({
          prompt: trimmed,
          language: tutorLang,
          subject,
          questionContext: contextNote || undefined,
          history: nextHistory.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        setErrorMsg(data.error || 'Unable to reach the AI tutor right now.');
        return;
      }
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: 'assistant', text: data.reply! },
      ]);
      setContextNote('');
    } catch {
      setErrorMsg('Network error while contacting the AI tutor. Check your connection.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="eduprep-tutor-page space-y-5 animate-fade-up">
      <section className="eduprep-tutor-hero relative overflow-hidden rounded-[1.5rem] border border-blue-400/25 bg-gradient-to-r from-[#102b69] via-[#183b86] to-[#312b79] p-5 shadow-lg sm:p-7">
        <div className="pointer-events-none absolute -right-10 -top-14 h-48 w-48 rounded-full bg-cyan-300/10 blur-3xl" />
        <div className="relative flex items-start gap-3 sm:gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-cyan-200">
            <Sparkles className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-cyan-200">EduPrep intelligent learning</p>
            <h2 className="mt-1 text-xl font-extrabold text-white sm:text-2xl">Your personal AI Tutor</h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-blue-100">Learn difficult topics step by step, ask follow-up questions, and prepare for your exams in Afaan Oromoo, Amharic, or English.</p>
            <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold text-white/90">
              <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1">Concept explanations</span>
              <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1">Exam practice</span>
              <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1">3 languages</span>
            </div>
          </div>
        </div>
      </section>
      <SectionHeader
        title={t.tutor.title}
        subtitle={t.tutor.subtitle}
        action={
          <>
            <Select
              aria-label="Tutor subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-auto min-w-[140px]"
            >
              <option value="General">General Grade 12</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.titleEn}>
                  {s.titleEn}
                </option>
              ))}
            </Select>
            <LanguageSelector value={tutorLang} onChange={setTutorLang} />
            {messages.length > 0 && (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => {
                  setMessages([]);
                  setContextNote('');
                  setErrorMsg(null);
                }}
              >
                {t.tutor.clearChat}
              </Button>
            )}
          </>
        }
      />

      <Card padding="none" className="eduprep-tutor-chat flex min-h-[460px] flex-col overflow-hidden">
        {/* Conversation Area */}
        <div className="eduprep-tutor-messages flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          {messages.length === 0 ? (
            <div className="mx-auto max-w-2xl py-6 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-[var(--radius-md)] bg-[var(--bg-surface-muted)] text-[var(--text-accent)]">
                <Sparkles className="h-6 w-6" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                Ask anything in Afaan Oromoo, Amharic, or English
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Try one of these Grade 12 suggested prompts to get started.
              </p>
              <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
                {t.tutor.quickPrompts.map((qp) => (
                  <button
                    key={qp}
                    type="button"
                    onClick={() => void sendMessage(qp)}
                    className="btn-neu-secondary min-h-[48px] rounded-[var(--radius-md)] px-4 py-3 text-left text-xs font-medium leading-snug"
                  >
                    {qp}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-[var(--radius-lg)] px-4 py-3 sm:max-w-2xl ${
                    msg.role === 'user'
                      ? 'pill-glow-active text-sm font-medium whitespace-pre-wrap'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]'
                  }`}
                >
                  {msg.role === 'user' ? msg.text : <FormattedAnswer text={msg.text} />}
                </div>
              </div>
            ))
          )}

          {/* Typing Indicator */}
          {loading && (
            <div className="flex justify-start" aria-live="polite" aria-label="Tutor is typing">
              <div className="inline-flex items-center gap-1.5 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-4 py-3">
                <span className="h-2 w-2 rounded-full bg-[var(--text-accent)] animate-bounce [animation-delay:-0.2s]" />
                <span className="h-2 w-2 rounded-full bg-[var(--text-accent)] animate-bounce [animation-delay:-0.1s]" />
                <span className="h-2 w-2 rounded-full bg-[var(--text-accent)] animate-bounce" />
                <span className="ml-2 text-xs text-[var(--text-muted)]">Thinking…</span>
              </div>
            </div>
          )}

          {errorMsg && <ErrorBanner message={errorMsg} />}
          <div ref={bottomRef} />
        </div>

        {/* Sticky Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="eduprep-tutor-composer border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
        >
          {contextNote && (
            <p className="mb-2 truncate rounded-[var(--radius-sm)] bg-[var(--bg-surface-muted)] px-3 py-1.5 text-xs text-[var(--text-muted)]">
              Context: {contextNote}
            </p>
          )}
          <div className="flex items-center gap-2.5">
            <Input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={2000}
              placeholder={t.tutor.placeholder}
              aria-label="Ask the AI tutor"
            />
            <Button
              type="submit"
              disabled={loading || !input.trim()}
              leftIcon={<Send className="h-4 w-4" aria-hidden="true" />}
              className="shrink-0"
            >
              <span className="hidden sm:inline">{t.tutor.send}</span>
            </Button>
          </div>
          <p className="mt-2 text-xs text-[var(--text-muted)]">{t.tutor.disclaimer}</p>
        </form>
      </Card>
    </div>
  );
}
