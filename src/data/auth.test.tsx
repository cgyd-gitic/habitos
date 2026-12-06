import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AuthGate, type AuthPort } from './auth';

const port = (session: boolean) => {
  const sent: string[] = [];
  const codes: [string, string][] = [];
  const logins: [string, string][] = [];
  const p: AuthPort = {
    getSession: async () => session, onChange: () => () => {},
    sendMagicLink: async (e) => { sent.push(e); },
    verifyCode: async (e, c) => { codes.push([e, c]); if (c !== '123456') throw new Error('Código incorrecto'); },
    signInWithPassword: async (e, pw) => { logins.push([e, pw]); if (pw !== 'buena-clave') throw new Error('Invalid login credentials'); },
  };
  return Object.assign(p, { sent, codes, logins });
};

test('con sesión muestra la app', async () => {
  render(<AuthGate auth={port(true)}><p>dentro</p></AuthGate>);
  expect(await screen.findByText('dentro')).toBeVisible();
});

test('se entra con email y contraseña', async () => {
  const p = port(false);
  render(<AuthGate auth={p}><p>dentro</p></AuthGate>);
  await userEvent.type(await screen.findByLabelText('Email'), 'yo@example.com');
  await userEvent.type(screen.getByLabelText('Contraseña'), 'buena-clave');
  await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
  expect(p.logins).toEqual([['yo@example.com', 'buena-clave']]);
});

test('contraseña incorrecta: lo dice en castellano', async () => {
  const p = port(false);
  render(<AuthGate auth={p}><p>dentro</p></AuthGate>);
  await userEvent.type(await screen.findByLabelText('Email'), 'yo@example.com');
  await userEvent.type(screen.getByLabelText('Contraseña'), 'mala');
  await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
  expect(await screen.findByText('Email o contraseña incorrectos.')).toBeVisible();
});

test('sin contraseña se puede pedir un enlace por correo', async () => {
  const p = port(false);
  render(<AuthGate auth={p}><p>dentro</p></AuthGate>);
  await userEvent.type(await screen.findByLabelText('Email'), 'yo@example.com');
  await userEvent.click(screen.getByRole('button', { name: 'Enviarme un enlace' }));
  expect(p.sent).toEqual(['yo@example.com']);
  expect(await screen.findByText(/Revisa tu correo/)).toBeVisible();
  expect(screen.queryByText('dentro')).toBeNull();
});

test('pedir enlace sin email avisa en vez de enviar', async () => {
  const p = port(false);
  render(<AuthGate auth={p}><p>dentro</p></AuthGate>);
  await userEvent.click(await screen.findByRole('button', { name: 'Enviarme un enlace' }));
  expect(p.sent).toEqual([]);
  expect(screen.getByText('Escribe tu email primero.')).toBeVisible();
});

test('si el correo trae código, también se puede entrar con él', async () => {
  const p = port(false);
  render(<AuthGate auth={p}><p>dentro</p></AuthGate>);
  await userEvent.type(await screen.findByLabelText('Email'), 'yo@example.com');
  await userEvent.click(screen.getByRole('button', { name: 'Enviarme un enlace' }));
  await userEvent.type(await screen.findByLabelText('Código del correo (si lo trae)'), '000000');
  await userEvent.click(screen.getByRole('button', { name: 'Entrar con el código' }));
  expect(await screen.findByText(/Código incorrecto/)).toBeVisible();
  expect(p.codes).toEqual([['yo@example.com', '000000']]);
});
