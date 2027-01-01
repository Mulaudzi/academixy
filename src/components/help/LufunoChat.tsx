import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useRequestLease } from '@/hooks/useRequestLease';
import api from '@/lib/api';
import './LufunoChat.css';

type Reply = {
  answer: string;
  links: { label: string; path: string }[];
  ai_unavailable?: boolean;
  local_only?: boolean;
};
type Turn = { question: string; reply?: Reply };
const transcriptKey = 'academixy.lufuno.transcript.v1';

function restoreTurns(scope: string): Turn[] {
  try {
    const saved = JSON.parse(sessionStorage.getItem(transcriptKey) ?? 'null');
    if (saved?.scope !== scope || !Array.isArray(saved.turns)) return [];
    return saved.turns.filter((turn: Turn | null): turn is Turn =>
      typeof turn?.question === 'string' && typeof turn.reply?.answer === 'string'
        && Array.isArray(turn.reply.links) && turn.reply.links.every(link =>
          typeof link?.label === 'string' && /^\/(?!\/)/.test(link?.path ?? ''))).slice(-20);
  } catch {
    return [];
  }
}


export function LufunoChat({ scope, page, signedIn }: { scope: string; page: string; signedIn: boolean }) {
  const [schoolChat, setSchoolChat] = useState<boolean | null>(signedIn ? null : false);
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState<Turn[]>(() => restoreTurns(scope));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const launcher = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const begin = useRequestLease(scope);

  useEffect(() => {
    if (!signedIn) return;
    const lease = begin('availability');
    api.get<{ available: boolean }>('/help/assistant', { signal: lease.signal })
      .then(({ data }) => { if (lease.current()) setSchoolChat(data.available === true); })
      .catch(() => { if (lease.current()) setSchoolChat(false); })
      .finally(lease.finish);
    return lease.cancel;
  }, [begin, signedIn]);

  useEffect(() => {
    try {
      const completed = turns.filter(turn => turn.reply);
      if (completed.length) sessionStorage.setItem(transcriptKey, JSON.stringify({ scope, turns: completed }));
      else sessionStorage.removeItem(transcriptKey);
    } catch {
      // A blocked browser storage policy should leave chat usable during the current visit.
    }
  }, [scope, turns]);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  useEffect(() => {
    if (open && transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [open, turns, busy]);

  function close() {
    setOpen(false);
    launcher.current?.focus();
  }

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = question.trim();
    if (busy || schoolChat === null || text.length < 2) return;
    const history = turns.slice(-5).flatMap(({ question: previous, reply }) =>
      reply && !reply.local_only ? [{ question: previous, answer: Array.from(reply.answer).slice(0, 1200).join('') }] : []);
    const lease = begin('ask');
    setBusy(true);
    setError('');
    setQuestion('');
    setTurns(previous => [...previous.slice(-19), { question: text }]);
    try {
      const endpoint = schoolChat ? '/help/assistant' : '/help/assistant/public';
      const { data } = await api.post<Reply>(endpoint, {
        question: text, history, page, chat_version: 2,
      }, { signal: lease.signal });
      if (lease.current()) setTurns(previous => [...previous.slice(0, -1), { question: text, reply: data }]);
    } catch (problem) {
      if (lease.current()) {
        setTurns(previous => previous.slice(0, -1));
        setQuestion(current => current || text);
        setError(problem instanceof Error ? problem.message : 'Lufuno could not answer right now.');
      }
    } finally {
      if (lease.current()) setBusy(false);
      lease.finish();
    }
  }

  return <div className="lufuno-widget">
    {open && <section id="lufuno-panel" className="lufuno-panel" aria-labelledby="lufuno-title"
      onKeyDown={event => { if (event.key === 'Escape') close(); }}>
      <header className="lufuno-heading">
        <div>
          <h2 id="lufuno-title">Lufuno</h2>
          <p>Academixy assistant</p>
        </div>
        <button type="button" aria-label="Minimise Lufuno" onClick={close}>×</button>
      </header>
      <div className="lufuno-transcript" ref={transcript} role="log" aria-label="Lufuno conversation" aria-relevant="additions text">
        <p className="lufuno-message">Hi, I’m Lufuno. What are you working on in Academixy today?</p>
        {turns.map(({ question: text, reply }, index) => <div className="lufuno-turn" key={index}>
          <p className="lufuno-message lufuno-message-user"><span className="sr-only">You: </span>{text}</p>
          {reply && <div className="lufuno-message">
            <p><span className="sr-only">Lufuno: </span>{reply.answer}</p>
            {reply.links.length > 0 && <div className="lufuno-links">
              {reply.links.map(link => <Link key={link.path} to={link.path}>{link.label}</Link>)}
            </div>}
            {reply.ai_unavailable && <p className="lufuno-source">Live AI is temporarily unavailable. This reply uses Academixy help.</p>}
          </div>}
        </div>)}
        {busy && <p className="lufuno-status" role="status">Lufuno is replying…</p>}
      </div>
      <form className="lufuno-composer" onSubmit={ask}>
        {error && <p role="alert" className="lufuno-error">{error}</p>}
        <p className="lufuno-privacy">Lufuno is AI. Keep personal records and passwords out of your messages.</p>
        <div className="lufuno-send">
          <label className="sr-only" htmlFor="lufuno-question">Message Lufuno</label>
          <textarea id="lufuno-question" ref={input} value={question} onChange={event => setQuestion(event.target.value)}
            required minLength={2} maxLength={800} rows={2} placeholder="Type a message…"
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                if (!busy && question.trim().length >= 2) event.currentTarget.form?.requestSubmit();
              }
            }} />
          <Button type="submit" disabled={busy || schoolChat === null || question.trim().length < 2}>Send</Button>
        </div>
      </form>
    </section>}
    <button type="button" className="lufuno-launcher" ref={launcher} aria-expanded={open}
      aria-controls={open ? 'lufuno-panel' : undefined} onClick={() => { if (open) close(); else setOpen(true); }}>
      <span aria-hidden="true">✦</span> <span className="launcher-label">Ask Lufuno</span>
    </button>
  </div>;
}

