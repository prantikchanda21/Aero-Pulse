import { useEffect, useId, useRef, useState } from 'react';
import { Send, Sparkles } from 'lucide-react';
import { UI } from '../config/constants';
import { answerIndexFor } from '../utils/insights';
import { sanitize } from '../utils/security';

/** Order matches the answer indices in utils/insights (ANSWER). */
const QUICK_PROMPTS = [
  'Is it safe outside?',
  'Compare my routes',
  'Best time to exercise?',
  'Explain pollutants',
  'Plan my family’s day',
  'Indoor air hacks',
  'Greener alternatives',
] as const;

const INITIAL_REPLY =
  'Ask about today’s smog, your family’s routine, indoor air, greener commutes or the best time to go out.';

interface AirAssistantProps {
  /** Dashboard summary sent to the optional AI enhancement. */
  context: string;
  /** Deterministic local answers (see utils/insights). */
  answers: readonly string[];
}

/** Ask the optional server-side Gemini proxy to rephrase the local answer. */
async function requestEnhancement(question: string, context: string, signal: AbortSignal): Promise<string> {
  const response = await fetch('/api/assistant', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    signal,
    body: JSON.stringify({ question, context }),
  });
  if (!response.ok) throw new Error('Unavailable');
  const json: unknown = await response.json();
  const answer = sanitize((json as { answer?: unknown } | null)?.answer, UI.ANSWER_MAX_LENGTH);
  if (!answer) throw new Error('Invalid response');
  return answer;
}

/**
 * Local-first assistant. Answers are computed offline from the dashboard;
 * Gemini enhancement is opt-in and degrades gracefully.
 */
export default function AirAssistant({ context, answers }: AirAssistantProps) {
  const [message, setMessage] = useState('');
  const [reply, setReply] = useState(INITIAL_REPLY);
  const [busy, setBusy] = useState(false);
  const [enhance, setEnhance] = useState(false);
  const [notice, setNotice] = useState('');
  const controller = useRef<AbortController>();
  const inputId = useId();
  const disclosureId = useId();

  // Cancel any in-flight request when the dashboard context changes or on unmount.
  useEffect(() => {
    controller.current?.abort();
    controller.current = undefined;
    setBusy(false);
    setNotice('');
    setReply('Context updated. Ask about your current conditions.');
    return () => controller.current?.abort();
  }, [context]);

  async function ask(raw: string, presetIndex?: number): Promise<void> {
    const question = sanitize(raw, UI.QUESTION_MAX_LENGTH);
    if (!question || busy) return;

    setReply(answers[presetIndex ?? answerIndexFor(question)] ?? 'No estimate available.');
    setMessage('');
    setNotice('');
    if (!enhance) return;

    setBusy(true);
    const current = new AbortController();
    controller.current = current;
    const timer = setTimeout(() => current.abort(), UI.ASSISTANT_TIMEOUT_MS);
    try {
      const answer = await requestEnhancement(question, context, current.signal);
      if (!current.signal.aborted && controller.current === current) {
        setReply(`${answer} (Gemini-enhanced; verify advice.)`);
      }
    } catch {
      if (controller.current === current) setNotice('Enhancement unavailable; local answer retained.');
    } finally {
      clearTimeout(timer);
      if (controller.current === current) setBusy(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="assistant-title">
      <div className="eyebrow">
        <Sparkles size={15} aria-hidden="true" /> AIR ASSISTANT
      </div>
      <h2 id="assistant-title">Ask AeroPulse</h2>
      <div className="assistant-answer" aria-live="polite" aria-busy={busy}>
        {reply}
      </div>

      <div className="chips" role="group" aria-label="Suggested questions">
        {QUICK_PROMPTS.map((prompt, i) => (
          <button key={prompt} type="button" disabled={busy} onClick={() => void ask(prompt, i)}>
            {prompt}
          </button>
        ))}
      </div>

      <form
        className="inline"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(message);
        }}
      >
        <label htmlFor={inputId} className="sr-only">
          Ask assistant
        </label>
        <input
          id={inputId}
          placeholder="e.g. How do I keep my kids safe indoors?"
          maxLength={UI.QUESTION_MAX_LENGTH}
          autoComplete="off"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
        <button aria-label="Send question" disabled={busy || !message.trim()} type="submit">
          <Send size={17} aria-hidden="true" />
        </button>
      </form>

      <label>
        <input
          type="checkbox"
          checked={enhance}
          disabled={busy}
          aria-describedby={disclosureId}
          onChange={(e) => setEnhance(e.target.checked)}
        />{' '}
        Use Gemini enhancement
      </label>
      <small id={disclosureId}>
        Optional: sends your question and dashboard estimates, including selected health profile, to Google
        via the server. Local answers work without AI.
      </small>
      <small role="status">{notice}</small>
    </section>
  );
}
