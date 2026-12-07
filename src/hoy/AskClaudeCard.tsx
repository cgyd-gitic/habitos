import { useState } from 'react';
import { Sparkles } from 'lucide-react';

const INPUT = { width: '100%', padding: 12, borderRadius: 10, border: '1px solid var(--line)', fontSize: 16, marginBottom: 10, fontFamily: 'inherit', resize: 'vertical' } as const;

/** Tarjeta para preguntar a Claude con el contexto de salud (vía la función ask-claude). */
export function AskClaudeCard({ ask }: { ask: (question: string) => Promise<string> }) {
  const [q, setQ] = useState('');
  const [answer, setAnswer] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const question = q.trim();
    if (!question || busy) return;
    setBusy(true); setErr(''); setAnswer('');
    try { setAnswer(await ask(question)); }
    catch (x) { setErr(`No se pudo preguntar: ${(x as Error).message}`); }
    finally { setBusy(false); }
  }

  return (
    <form className="card" onSubmit={submit}>
      <label className="t" htmlFor="ask-q"><Sparkles size={15} strokeWidth={2} aria-hidden="true" />Pregunta a Claude</label>
      <textarea id="ask-q" rows={3} maxLength={2000} value={q} onChange={e => setQ(e.target.value)} style={INPUT}
        placeholder="¿Cómo ha ido mi recuperación esta semana?" />
      <button type="submit" className="btn" disabled={!q.trim() || busy}>{busy ? 'Pensando…' : 'Preguntar'}</button>
      {answer && <p className="p" role="status" style={{ marginTop: 10, whiteSpace: 'pre-wrap' }}>{answer}</p>}
      {err && <p className="muted" role="alert" style={{ marginTop: 8 }}>{err}</p>}
    </form>
  );
}
