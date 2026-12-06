import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AuthGate, type AuthPort } from './auth';

const port = (session: boolean): AuthPort & { sent: string[]; codes: [string, string][] } => {
  const sent: string[] = [];
  const codes: [string, string][] = [];
  return {
    sent, codes, getSession: async () => session, onChange: () => () => {},
    sendMagicLink: async (e) => { sent.push(e); },
    verifyCode: async (e, c) => { codes.push([e, c]); if (c !== '123456') throw new Error('Código incorrecto'); },
  };
};

test('sin sesión pide el email y envía el enlace', async () => {
  const p = port(false);
  render(<AuthGate auth={p}><p>dentro</p></AuthGate>);
  await userEvent.type(await screen.findByLabelText('Email'), 'yo@example.com');
  await userEvent.click(screen.getByRole('button', { name: 'Enviar enlace' }));
  expect(p.sent).toEqual(['yo@example.com']);
  expect(await screen.findByText(/Revisa tu correo/)).toBeVisible();
  expect(screen.queryByText('dentro')).toBeNull();
});

test('con sesión muestra la app', async () => {
  render(<AuthGate auth={port(true)}><p>dentro</p></AuthGate>);
  expect(await screen.findByText('dentro')).toBeVisible();
});

test('en la app instalada se entra con el código de 6 dígitos del correo', async () => {
  const p = port(false);
  render(<AuthGate auth={p}><p>dentro</p></AuthGate>);
  await userEvent.type(await screen.findByLabelText('Email'), 'yo@example.com');
  await userEvent.click(screen.getByRole('button', { name: 'Enviar enlace' }));
  await userEvent.type(await screen.findByLabelText('Código del correo'), '123456');
  await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
  expect(p.codes).toEqual([['yo@example.com', '123456']]);
});

test('un código incorrecto muestra el error', async () => {
  const p = port(false);
  render(<AuthGate auth={p}><p>dentro</p></AuthGate>);
  await userEvent.type(await screen.findByLabelText('Email'), 'yo@example.com');
  await userEvent.click(screen.getByRole('button', { name: 'Enviar enlace' }));
  await userEvent.type(await screen.findByLabelText('Código del correo'), '000000');
  await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
  expect(await screen.findByText(/Código incorrecto/)).toBeVisible();
});
