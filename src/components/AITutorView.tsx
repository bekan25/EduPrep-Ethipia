import { useEffect, useRef, useState } from 'react';
import { FileText, Paperclip, Send, Sparkles, Trash2, X } from 'lucide-react';
import type { TranslationStrings } from '../i18n/translations.ts';
import { apiFetch } from '../lib/apiClient.ts';
import type { Language, Subject } from '../shared/types.ts';
import { LanguageSelector } from './LanguageSelector.tsx';
import { FormattedAnswer } from './FormattedAnswer.tsx';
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
  const [errorMsg, setErrorMsg] = useState<string | null>(null);\n  const [documentFile, setDocumentFile] = useState<File | null>(null);\n  const fileInputRef = useRef<HTMLInputElement>(null);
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
    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text: documentFile ? `📄 ${documentFile.name}\\n${trimmed}` : trimmed };
    const nextHistory = [...messages, userMsg].slice(-8);
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const res = documentFile
        ? await apiFetch('/api/ai/tutor/document', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/pdf',
              'X-Document-Question-Base64': btoa(Array.from(new TextEncoder().encode(trimmed), (byte) => String.fromCharCode(byte)).join('')),
              'X-Document-Subject': subject,
              'X-Document-Language': tutorLang,
            },
            body: documentFile,
          })
        : await apiFetch('/api/ai/tutor', {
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
      const assistantMsg: ChatMessage = { id: `a-${Date.now()}`, role: 'assistant', text: data.reply.slice(0, 12000) };
      setMessages((prev) => [...prev, assistantMsg].slice(-8));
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
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              id="tutor-pdf-upload"
              type="file"
              accept="application/pdf,.pdf"
              className="sr-only"
              disabled={loading}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
                if (!isPdf) {
                  setErrorMsg('Please choose a PDF document.');
                  event.target.value = '';
                  return;
                }
                if (file.size > 8 * 1024 * 1024) {
                  setErrorMsg('PDF is too large. Maximum file size is 8 MB.');
                  event.target.value = '';
                  return;
                }
                setErrorMsg(null);
                setDocumentFile(file);
              }}
            />
            <label
              htmlFor="tutor-pdf-upload"
              className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-[var(--text-accent)]"
            >
              <Paperclip className="h-4 w-4" aria-hidden="true" />
              Attach textbook PDF
            </label>
            {documentFile && (
              <span className="inline-flex max-w-full items-center gap-2 rounded-xl border border-cyan-500/20 bg-cyan-500/5 px-3 py-2 text-xs text-[var(--text-secondary)]">
                <FileText className="h-4 w-4 shrink-0 text-cyan-600" aria-hidden="true" />
                <span className="max-w-[190px] truncate">{documentFile.name}</span>
                <span className="shrink-0 text-[var(--text-muted)]">{(documentFile.size / (1024 * 1024)).toFixed(1)} MB</span>
                <button type="button" aria-label="Remove PDF" onClick={() => {
                  setDocumentFile(null);
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }} className="rounded-full p-1 hover:bg-[var(--bg-surface)]">
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </span>
            )}
          </div>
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
          <p className="mt-2 text-xs text-[var(--text-muted)]">{documentFile ? 'Your PDF is sent to Google Gemini to answer this question. It is not saved in EduPrep.' : t.tutor.disclaimer} Maximum PDF size: 8 MB.</p>
        </form>
      </Card>
    </div>
  );
}