import { useState, type FormEvent } from 'react';

const INPUT = { width: '100%', padding: 12, borderRadius: 10, border: '1px solid var(--line)', fontSize: 16, marginBottom: 10 } as const;

/** Poner o cambiar la contraseña (para entrar desde la app del iPhone sin código por correo). */
export function PasswordCard({ setPassword }: { setPassword: (pw: string) => Promise<void> }) {
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [msg, setMsg] = useState('');
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (pw.length < 8) { setMsg('Mínimo 8 caracteres.'); return; }
    if (pw !== pw2) { setMsg('Las dos contraseñas no coinciden.'); return; }
    try { await setPassword(pw); setPw(''); setPw2(''); setMsg('Contraseña guardada. Ya puedes entrar con ella en el iPhone.'); }
    catch (err) { setMsg(`No se pudo guardar: ${(err as Error).message}`); }
  };
  return (
    <form className="card" onSubmit={save}>
      <div className="t">Contraseña</div>
      <p className="p" style={{ marginBottom: 8 }}>Para entrar desde la app instalada en el iPhone.</p>
      <label className="t" htmlFor="pw1">Nueva contraseña</label>
      <input id="pw1" type="password" autoComplete="new-password" value={pw} onChange={e => setPw(e.target.value)} style={INPUT} />
      <label className="t" htmlFor="pw2">Repite la contraseña</label>
      <input id="pw2" type="password" autoComplete="new-password" value={pw2} onChange={e => setPw2(e.target.value)} style={INPUT} />
      <button className="btn" type="submit">Guardar contraseña</button>
      {msg && <p className="muted" role="status" style={{ marginTop: 8 }}>{msg}</p>}
    </form>
  );
}
