import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PasswordCard } from './PasswordCard';

test('guarda la contraseña si las dos coinciden y tiene 8 caracteres o más', async () => {
  const setPassword = vi.fn(async () => {});
  render(<PasswordCard setPassword={setPassword} />);
  await userEvent.type(screen.getByLabelText('Nueva contraseña'), 'larga-y-segura');
  await userEvent.type(screen.getByLabelText('Repite la contraseña'), 'larga-y-segura');
  await userEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
  expect(setPassword).toHaveBeenCalledWith('larga-y-segura');
  expect(await screen.findByText(/Contraseña guardada/)).toBeVisible();
});

test('no guarda si no coinciden o es corta', async () => {
  const setPassword = vi.fn(async () => {});
  render(<PasswordCard setPassword={setPassword} />);
  await userEvent.type(screen.getByLabelText('Nueva contraseña'), 'corta');
  await userEvent.type(screen.getByLabelText('Repite la contraseña'), 'corta');
  await userEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
  expect(screen.getByText('Mínimo 8 caracteres.')).toBeVisible();
  await userEvent.clear(screen.getByLabelText('Nueva contraseña'));
  await userEvent.type(screen.getByLabelText('Nueva contraseña'), 'larga-y-segura');
  await userEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
  expect(screen.getByText('Las dos contraseñas no coinciden.')).toBeVisible();
  expect(setPassword).not.toHaveBeenCalled();
});

test('muestra el error del servidor', async () => {
  render(<PasswordCard setPassword={async () => { throw new Error('Password should be at least 8 characters'); }} />);
  await userEvent.type(screen.getByLabelText('Nueva contraseña'), 'larga-y-segura');
  await userEvent.type(screen.getByLabelText('Repite la contraseña'), 'larga-y-segura');
  await userEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
  expect(await screen.findByText(/No se pudo guardar/)).toBeVisible();
});
