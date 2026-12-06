import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AuthGate, type AuthPort } from './auth';

const port = (session: boolean): AuthPort & { sent: string[] } => {
  const sent: string[] = [];
  return { sent, getSession: async () => session, onChange: () => () => {}, sendMagicLink: async (e) => { sent.push(e); } };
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
