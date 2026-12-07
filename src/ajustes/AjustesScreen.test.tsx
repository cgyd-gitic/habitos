import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AjustesScreen, type AjustesDeps, DEFAULT_SETTINGS, type Settings } from './AjustesScreen';
import { SettingsGate } from './Onboarding';

const baseDeps = (over: Partial<AjustesDeps> = {}): AjustesDeps => ({
  loadSettings: async () => DEFAULT_SETTINGS,
  saveSettings: vi.fn(async () => {}),
  loadPersons: async () => [],
  addPerson: vi.fn(async (p) => ({ id: 'p1', ...p })),
  removePerson: vi.fn(async () => {}),
  loadTemplate: async () => ({}),
  saveTemplate: vi.fn(async () => {}),
  pushState: () => 'default',
  subscribe: vi.fn(async () => 'granted' as const),
  loadSupplements: async () => [],
  addSupplement: vi.fn(async (x) => ({ id: 's1', active: true, ...x })),
  removeSupplement: vi.fn(async () => {}),
  ...over,
});

const renderAjustes = (over: Partial<AjustesDeps> = {}) => render(<AjustesScreen deps={baseDeps(over)} />);

test('desactivar «Pausas activas» lo guarda en rules.disabled', async () => {
  const save = vi.fn(async () => {});
  renderAjustes({ saveSettings: save });
  await userEvent.click(await screen.findByRole('switch', { name: 'Pausas activas' }));
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ rules: { disabled: ['pausa'] } }));
});

test('volver a activar quita la regla de rules.disabled', async () => {
  const save = vi.fn(async () => {});
  renderAjustes({ saveSettings: save, loadSettings: async () => ({ ...DEFAULT_SETTINGS, rules: { disabled: ['pausa', 'agua'] } }) });
  const sw = await screen.findByRole('switch', { name: 'Pausas activas' });
  expect(sw).toHaveAttribute('aria-checked', 'false');
  await userEvent.click(sw);
  expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ rules: { disabled: ['agua'] } }));
});

test('añadir persona con frecuencia', async () => {
  const add = vi.fn(async (p: { name: string; every_days: number }) => ({ id: 'p1', ...p }));
  renderAjustes({ addPerson: add });
  await userEvent.type(await screen.findByLabelText('Nombre'), 'Mamá');
  await userEvent.clear(screen.getByLabelText('Cada cuántos días'));
  await userEvent.type(screen.getByLabelText('Cada cuántos días'), '5');
  await userEvent.click(screen.getByRole('button', { name: 'Añadir' }));
  expect(add).toHaveBeenCalledWith({ name: 'Mamá', every_days: 5 });
  expect(await screen.findByText('Mamá')).toBeVisible();
  expect(screen.getByText('cada 5 días')).toBeVisible();
});

test('no añade una persona sin nombre ni con frecuencia fuera de 1–90', async () => {
  const add = vi.fn();
  renderAjustes({ addPerson: add });
  await userEvent.click(await screen.findByRole('button', { name: 'Añadir' }));
  await userEvent.type(screen.getByLabelText('Nombre'), 'Ana');
  await userEvent.clear(screen.getByLabelText('Cada cuántos días'));
  await userEvent.type(screen.getByLabelText('Cada cuántos días'), '0');
  await userEvent.click(screen.getByRole('button', { name: 'Añadir' }));
  expect(add).not.toHaveBeenCalled();
});

test('cambiar la hora de despertar se guarda', async () => {
  const save = vi.fn(async () => {});
  renderAjustes({ saveSettings: save });
  const wake = await screen.findByLabelText('Me levanto');
  await userEvent.clear(wake);
  await userEvent.type(wake, '06:45');
  await userEvent.tab();
  expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ wake_time: '06:45' }));
});

test('colocar CrossFit en el miércoles de la semana tipo lo guarda en el día 3', async () => {
  const saveTpl = vi.fn(async (_t: Record<number, { kind: string }[]>) => {});
  renderAjustes({ saveTemplate: saveTpl });
  await userEvent.click(await screen.findByRole('button', { name: /^CrossFit$/ }));
  await userEvent.click(screen.getByRole('button', { name: 'Colocar en X' }));
  await userEvent.click(screen.getByRole('button', { name: 'Guardar semana tipo' }));
  const tpl = saveTpl.mock.calls[0][0];
  expect(tpl[3].map(a => a.kind)).toEqual(['crossfit']);
});

test('sin settings se muestra el primer uso', async () => {
  render(<SettingsGate deps={baseDeps({ loadSettings: async () => null })}><div>App</div></SettingsGate>);
  expect(await screen.findByText('Paso 1 de 4')).toBeVisible();
  expect(screen.queryByText('App')).not.toBeInTheDocument();
});

test('con settings se muestra la app', async () => {
  render(<SettingsGate deps={baseDeps()}><div>App</div></SettingsGate>);
  expect(await screen.findByText('App')).toBeVisible();
});

test('el primer uso guarda el perfil y termina en la app', async () => {
  const save = vi.fn(async (_s: Settings) => {});
  render(<SettingsGate deps={baseDeps({ loadSettings: async () => null, saveSettings: save })}><div>App</div></SettingsGate>);
  await userEvent.click(await screen.findByRole('radio', { name: 'Hombre' }));
  await userEvent.type(screen.getByLabelText('Altura (cm)'), '178');
  await userEvent.type(screen.getByLabelText('Peso (kg)'), '78,5');
  await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ sex: 'm', height_cm: 178, fallback_weight_kg: 78.5 }));
  expect(screen.getByText('Paso 2 de 4')).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
  expect(screen.getByText('Paso 3 de 4')).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
  expect(screen.getByText('Paso 4 de 4')).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Empezar' }));
  expect(await screen.findByText('App')).toBeVisible();
});

test('cambiar un ajuste vuelve a generar los avisos de la semana', async () => {
  const regenerate = vi.fn(async () => {});
  renderAjustes({ regenerate });
  await userEvent.click(await screen.findByRole('switch', { name: 'Pausas activas' }));
  await vi.waitFor(() => expect(regenerate).toHaveBeenCalledTimes(1));
});

test('añadir un suplemento sugerido (con evidencia) en un toque', async () => {
  const add = vi.fn(async (x: { name: string; dose: string; moment: string }) => ({ id: 's1', active: true, ...x }));
  renderAjustes({ addSupplement: add as AjustesDeps['addSupplement'] });
  await userEvent.click(await screen.findByRole('button', { name: /Añadir Creatina monohidrato/ }));
  expect(add).toHaveBeenCalledWith({ name: 'Creatina monohidrato', dose: '3–5 g', moment: 'post_entreno' });
  expect(await screen.findByText('Creatina monohidrato · 3–5 g')).toBeVisible();
});

test('añadir un suplemento propio con su momento', async () => {
  const add = vi.fn(async (x: { name: string; dose: string; moment: string }) => ({ id: 's2', active: true, ...x }));
  renderAjustes({ addSupplement: add as AjustesDeps['addSupplement'] });
  await userEvent.type(await screen.findByLabelText('Suplemento'), 'Zinc');
  await userEvent.type(screen.getByLabelText('Dosis'), '15 mg');
  await userEvent.selectOptions(screen.getByLabelText('Momento'), 'cena');
  await userEvent.click(screen.getByRole('button', { name: 'Añadir suplemento' }));
  expect(add).toHaveBeenCalledWith({ name: 'Zinc', dose: '15 mg', moment: 'cena' });
});

test('quitar un suplemento', async () => {
  const remove = vi.fn(async () => {});
  renderAjustes({ removeSupplement: remove, loadSupplements: async () => [{ id: 's9', name: 'Magnesio', dose: '300 mg', moment: 'dormir', active: true }] });
  await userEvent.click(await screen.findByRole('button', { name: 'Quitar Magnesio' }));
  expect(remove).toHaveBeenCalledWith('s9');
  expect(screen.queryByText('Magnesio · 300 mg')).toBeNull();
});

test('con Supabase aparece la tarjeta de contraseña', async () => {
  renderAjustes({ setPassword: vi.fn(async () => {}) });
  expect(await screen.findByRole('button', { name: 'Guardar contraseña' })).toBeInTheDocument();
});

test('sin Supabase (demo) no hay tarjeta de contraseña', async () => {
  renderAjustes();
  await screen.findByText('Ajustes');
  expect(screen.queryByRole('button', { name: 'Guardar contraseña' })).toBeNull();
});

test('el año de nacimiento se guarda al salir del campo (para el gasto aproximado)', async () => {
  const saveSettings = vi.fn(async () => {});
  renderAjustes({ saveSettings });
  const f = await screen.findByLabelText('Año de nacimiento');
  await userEvent.type(f, '1990');
  await userEvent.tab();
  expect(saveSettings).toHaveBeenCalledWith(expect.objectContaining({ birth_year: 1990 }));
});
