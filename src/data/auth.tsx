import { useEffect, useState, type ReactNode, type FormEvent } from 'react';
import { getSupabase } from './supabase';

export interface AuthPort {
  getSession(): Promise<boolean>;
  onChange(cb: (hasSession: boolean) => void): () => void;
  sendMagicLink(email: string): Promise<void>;
}

export const supabaseAuth: AuthPort = {
  async getSession() { return Boolean((await getSupabase().auth.getSession()).data.session); },
  onChange(cb) {
    const { data } = getSupabase().auth.onAuthStateChange((_e, s) => cb(Boolean(s)));
    return () => data.subscription.unsubscribe();
  },
  async sendMagicLink(email) {
    const { error } = await getSupabase().auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin + window.location.pathname } });
    if (error) throw new Error(error.message);
  },
};

export function AuthGate({ children, auth = supabaseAuth }: { children: ReactNode; auth?: AuthPort }) {
  const [state, setState] = useState<'loading' | 'out' | 'in'>('loading');
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    let alive = true;
    auth.getSession().then(s => alive && setState(s ? 'in' : 'out'));
    const off = auth.onChange(s => setState(s ? 'in' : 'out'));
    return () => { alive = false; off(); };
  }, [auth]);

  if (state === 'in') return <>{children}</>;
  if (state === 'loading') return <main className="screen"><p className="muted">Cargando…</p></main>;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try { await auth.sendMagicLink(email.trim()); setMsg('Revisa tu correo y abre el enlace desde este dispositivo.'); }
    catch (err) { setMsg(`No se pudo enviar: ${(err as Error).message}`); }
  };

  return (
    <main className="screen">
      <p className="eyebrow">Hábitos</p>
      <h1 className="title">Entrar</h1>
      <form className="card" onSubmit={submit}>
        <label className="t" htmlFor="email">Email</label>
        <input id="email" type="email" required value={email} onChange={e => setEmail(e.target.value)}
          style={{ width: '100%', padding: 12, borderRadius: 10, border: '1px solid var(--line)', fontSize: 16, marginBottom: 10 }} />
        <button className="btn" type="submit">Enviar enlace</button>
      </form>
      {msg && <p className="muted" role="status">{msg}</p>}
    </main>
  );
}
