import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HoyScreen, type HoyData, type HoyDeps } from './HoyScreen';
import type { Mismatch } from '@domain/today.ts';

const MOVED: Mismatch = { kind: 'moved', activityId: 'cf', from: '07:00', to: '10:12', workout: { start_at: '2026-12-08T09:12:00Z', end_at: '2026-12-08T10:05:00Z', type: 'HIIT', avg_hr: 138 } };

function renderHoy(over: Partial<HoyData & HoyDeps> = {}) {
  const data: HoyData = {
    day: '2026-12-08', dayType: 'libre', ctx: 'festivo', acts: [], mismatches: [], waterMl: 0, targetMl: 3400,
    health: { sleep_min: 430, hrv_ms: 58 }, caffeineMg: 0, supplements: [], weight: null, persons: [], meTime: [], balance: { workHours: 30, otherHours: 6 }, ...over,
  };
  const deps: HoyDeps = { acceptMove: vi.fn(), enqueueDrink: vi.fn(), markContacted: vi.fn(), markSupplement: vi.fn(), ...over };
  render(<HoyScreen data={data} deps={deps} />);
  return deps;
}

test('muestra la sugerencia de Salud y «Sí, muévelo» la acepta', async () => {
  const deps = renderHoy({ mismatches: [MOVED] });
  expect(screen.getByText(/Entreno detectado 10:12/)).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Sí, muévelo' }));
  expect(deps.acceptMove).toHaveBeenCalledWith(MOVED);
});

test('«No» no modifica el plan', async () => {
  const deps = renderHoy({ mismatches: [MOVED] });
  await userEvent.click(screen.getByRole('button', { name: 'No' }));
  expect(deps.acceptMove).not.toHaveBeenCalled();
  expect(screen.queryByText(/Entreno detectado/)).toBeNull();
});

test('+250 ml sin conexión se encola y suma en pantalla', async () => {
  const deps = renderHoy({ waterMl: 1000, targetMl: 3400 });
  await userEvent.click(screen.getByRole('button', { name: '+250 ml' }));
  expect(deps.enqueueDrink).toHaveBeenCalledWith('agua');
  expect(screen.getByText(/1,25 L/)).toBeVisible();
});

test('sin sueño de anoche muestra «Sin datos de anoche»', () => {
  renderHoy({ health: null });
  expect(screen.getByText('Sin datos de anoche')).toBeVisible();
});

test('Presente: persona vencida con «Hecho»', async () => {
  const deps = renderHoy({ persons: [{ id: 'a', name: 'Mamá', daysSince: 6 }] });
  expect(screen.getByText('Mamá')).toBeVisible();
  expect(screen.getByText('hace 6 días')).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Hecho: Mamá' }));
  expect(deps.markContacted).toHaveBeenCalledWith('a');
  expect(screen.queryByText('Mamá')).toBeNull();
});

test('balance semanal sin juicio', () => {
  renderHoy();
  expect(screen.getByText('Trabajo 30 h · Resto 6 h')).toBeVisible();
});

test('en cirugía Hoy ofrece «Silenciar 4 h» (en iPhone los avisos no muestran botones)', async () => {
  const snooze = vi.fn(async () => {});
  renderHoy({ dayType: 'cirugia_d1', ctx: undefined, snooze });
  await userEvent.click(screen.getByRole('button', { name: 'Silenciar 4 h' }));
  expect(snooze).toHaveBeenCalledTimes(1);
  expect(await screen.findByText(/Agua y comida en silencio hasta las/)).toBeVisible();
});

test('fuera de cirugía no aparece «Silenciar 4 h»', () => {
  renderHoy({ dayType: 'trabajo', snooze: vi.fn() });
  expect(screen.queryByRole('button', { name: 'Silenciar 4 h' })).toBeNull();
});

test('otras bebidas: un café suma a la hidratación y a la cafeína del día', async () => {
  const deps = renderHoy({ waterMl: 1000, caffeineMg: 80 });
  await userEvent.click(screen.getByRole('button', { name: 'Otra bebida' }));
  await userEvent.click(screen.getByRole('button', { name: /^Café · 100 ml$/ }));
  expect(deps.enqueueDrink).toHaveBeenCalledWith('cafe');
  expect(screen.getByText(/1,1 L/)).toBeVisible();
  expect(screen.getByText('Cafeína 160 de 400 mg')).toBeVisible();
});

test('la cerveza no cuenta para la hidratación', async () => {
  renderHoy({ waterMl: 1000 });
  await userEvent.click(screen.getByRole('button', { name: 'Otra bebida' }));
  await userEvent.click(screen.getByRole('button', { name: /^Cerveza · 330 ml$/ }));
  expect(screen.getByText(/^1,0 L/)).toBeVisible();
});

test('marcar un suplemento como tomado', async () => {
  const deps = renderHoy({ supplements: [{ id: 's1', label: 'Creatina 5 g', time: '08:15', taken: false }, { id: 's2', label: 'Magnesio 300 mg', time: '21:30', taken: true }] });
  expect(screen.getByText('Creatina 5 g')).toBeVisible();
  expect(screen.getByText('Tomado: Magnesio 300 mg')).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Tomado: Creatina 5 g' }));
  expect(deps.markSupplement).toHaveBeenCalledWith('s1');
  expect(screen.queryByRole('button', { name: 'Tomado: Creatina 5 g' })).toBeNull();
});

test('tendencia de peso en Hoy', () => {
  renderHoy({ weight: { avgKg: 78.3, prevAvgKg: 78, pctPerWeek: 0.38, status: 'en_rango' } });
  expect(screen.getByText('78,3 kg')).toBeVisible();
  expect(screen.getByText(/\+0,38 % semanal · en rango/)).toBeVisible();
});

const CHARTS = {
  steps: Array.from({ length: 7 }, (_, i) => ({ day: `2026-12-0${i + 2}`, value: i === 6 ? 6500 : 9000 })),
  sleep: Array.from({ length: 7 }, (_, i) => ({ day: `2026-12-0${i + 2}`, value: 420 })),
  rhr: Array.from({ length: 14 }, (_, i) => ({ day: `d${i}`, value: 50 + (i % 3) })),
  hrv: Array.from({ length: 14 }, (_, i) => ({ day: `d${i}`, value: i % 4 ? 55 : null })),
  weeklyWeight: [{ weekStart: '2026-11-23', kg: 78 }, { weekStart: '2026-11-30', kg: 78.3 }, { weekStart: '2026-12-07', kg: 78.5 }],
  activity: { minutes: 53, sessions: 1, avgHr: 138 },
};

test('muestra la actividad de hoy y las gráficas con tabla accesible', () => {
  renderHoy({ charts: CHARTS });
  expect(screen.getByText('53 min')).toBeVisible();
  expect(screen.getByText(/FC media 138/)).toBeVisible();
  expect(screen.getByRole('img', { name: /Pasos, últimos 7 días/ })).toBeInTheDocument();
  expect(screen.getByRole('img', { name: /Peso medio por semana/ })).toBeInTheDocument();
  expect(screen.getByRole('table', { name: /Peso medio por semana/ })).toHaveTextContent('78,5');
  expect(screen.getByText(/\+0,2 kg vs semana anterior/)).toBeVisible();
});

test('las tarjetas principales llevan icono decorativo', () => {
  const { container } = (renderHoy(), { container: document.body });
  expect(container.querySelectorAll('.t svg[aria-hidden="true"]').length).toBeGreaterThanOrEqual(4);
});

test('recuperación baja: lo dice con texto y sugiere bajar intensidad', () => {
  renderHoy({ readiness: { status: 'baja', hrvDelta: -9, rhrDelta: 3, baselineDays: 28 } });
  expect(screen.getByText('Recuperación baja')).toBeVisible();
  expect(screen.getByText(/VFC 9 ms por debajo de tu nivel/)).toBeVisible();
  expect(screen.getByText(/técnica o intensidad moderada/)).toBeVisible();
});

test('mientras aprende tu nivel, dice cuántos días lleva', () => {
  renderHoy({ readiness: { status: 'faltan_datos', hrvDelta: null, rhrDelta: null, baselineDays: 3 } });
  expect(screen.getByText(/Aprendiendo tu nivel: 3 de 7 días con VFC/)).toBeVisible();
});

test('muestra el gasto aproximado del día', () => {
  renderHoy({ charts: CHARTS, energy: { bmr: 1743, active: 600, source: 'salud', total: 2517 } });
  expect(screen.getByText(/Gasto aproximado/)).toBeVisible();
  expect(screen.getByText(/2517 kcal|2\.517 kcal/)).toBeVisible();
  expect(screen.getByText(/basal 1743|basal 1\.743/)).toBeVisible();
});

test('sin perfil completo explica qué falta para el gasto', () => {
  renderHoy({ charts: CHARTS, energy: null });
  expect(screen.getByText(/Para estimar el gasto/)).toBeVisible();
});

test('la tarjeta de Claude aparece solo si hay deps.ask', () => {
  renderHoy();
  expect(screen.queryByLabelText('Pregunta a Claude')).toBeNull();
});

test('con deps.ask se ve la tarjeta de Claude', () => {
  renderHoy({ ask: vi.fn() });
  expect(screen.getByLabelText('Pregunta a Claude')).toBeInTheDocument();
});
