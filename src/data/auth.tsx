import { useEffect, useState, type ReactNode, type FormEvent } from 'react';
import { getSupabase } from './supabase';

export interface AuthPort {
  getSession(): Promise<boolean>;
  onChange(cb: (hasSession: boolean) => void): () => void;
  sendMagicLink(email: string): Promise<void>;
  /** En el iPhone la app instalada no comparte sesión con Safari: se entra con el código del correo. */
  verifyCode(email: string, code: string): Promise<void>;
  /** Entrar con contraseña: funciona igual en el Mac y en la app instalada del iPhone. */
  signInWithPassword(email: string, password: string): Promise<void>;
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
  async verifyCode(email, code) {
    const { error } = await getSupabase().auth.verifyOtp({ email, token: code, type: 'email' });
    if (error) throw new Error(error.message);
  },
  async signInWithPassword(email, password) {
    const { error } = await getSupabase().auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
  },
};

const INPUT = { width: '100%', padding: 12, borderRadius: 10, border: '1px solid var(--line)', fontSize: 16, marginBottom: 10 } as const;
const loginError = (m: string) => (/invalid login credentials/i.test(m) ? 'Email o contraseña incorrectos.' : `No se pudo entrar: ${m}`);

export function AuthGate({ children, auth = supabaseAuth }: { children: ReactNode; auth?: AuthPort }) {
  const [state, setState] = useState<'loading' | 'out' | 'in'>('loading');
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');

  useEffect(() => {
    let alive = true;
    auth.getSession().then(s => alive && setState(s ? 'in' : 'out'));
    const off = auth.onChange(s => setState(s ? 'in' : 'out'));
    return () => { alive = false; off(); };
  }, [auth]);

  if (state === 'in') return <>{children}</>;
  if (state === 'loading') return <main className="screen"><p className="muted">Cargando…</p></main>;

  const login = async (e: FormEvent) => {
    e.preventDefault();
    try { await auth.signInWithPassword(email.trim(), password); setMsg(''); }
    catch (err) { setMsg(loginError((err as Error).message)); }
  };

  const sendLink = async () => {
    if (!email.trim()) { setMsg('Escribe tu email primero.'); return; }
    try { await auth.sendMagicLink(email.trim()); setSentTo(email.trim()); setMsg('Revisa tu correo y abre el enlace en este dispositivo. Una vez dentro, pon una contraseña en Ajustes para entrar desde el iPhone.'); }
    catch (err) { setMsg(`No se pudo enviar: ${(err as Error).message}`); }
  };

  const verify = async (e: FormEvent) => {
    e.preventDefault();
    try { await auth.verifyCode(sentTo, code.trim()); setMsg(''); }
    catch (err) { setMsg(`No se pudo entrar: ${(err as Error).message}`); }
  };

  return (
    <main className="screen">
      <p className="eyebrow">Hábitos</p>
      <h1 className="title">Entrar</h1>
      <form className="card" onSubmit={login}>
        <label className="t" htmlFor="email">Email</label>
        <input id="email" type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} style={INPUT} />
        <label className="t" htmlFor="password">Contraseña</label>
        <input id="password" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} style={INPUT} />
        <button className="btn" type="submit">Entrar</button>
        <button className="btn ghost" type="button" style={{ marginTop: 8 }} onClick={sendLink}>Enviarme un enlace</button>
      </form>
      {sentTo && (
        <form className="card" onSubmit={verify}>
          <label className="t" htmlFor="otp">Código del correo (si lo trae)</label>
          <input id="otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={6} required value={code} onChange={e => setCode(e.target.value)}
            style={{ ...INPUT, fontSize: 20, letterSpacing: '.3em' }} />
          <button className="btn" type="submit">Entrar con el código</button>
        </form>
      )}
      {msg && <p className="muted" role="status">{msg}</p>}
    </main>
  );
}
