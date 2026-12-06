import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SemanaScreen, type SemanaDeps } from './SemanaScreen';
import type { Activity, ActivityKind } from '@domain/activities.ts';

let n = 0;
const a = (kind: ActivityKind, extra: Partial<Activity> = {}): Activity =>
  ({ id: `t${n++}`, day: '', kind, optional: false, details: {}, ...extra });
const TEMPLATE: Record<number, Activity[]> = {
  1: [a('crossfit'), a('trabajo'), a('clase')], 2: [a('crossfit'), a('trabajo')], 3: [a('crossfit'), a('trabajo'), a('clase')],
  4: [a('crossfit'), a('trabajo'), a('fuerza')], 5: [a('cf_equipo'), a('crossfit', { start: '08:00', end: '09:00' }), a('trabajo'), a('clase')],
  6: [a('cf_equipo', { optional: true })], 7: [],
};
interface Fixture { template: Record<number, Activity[]>; blocks: Activity[] }
const EMPTY_WEEK: Fixture = { template: {}, blocks: [] };
const TEMPLATE_WEEK: Fixture = { template: TEMPLATE, blocks: [] };
const WEEK_WITH_SURGERY_WED: Fixture = { template: TEMPLATE, blocks: [a('cirugia', { day: '2026-12-09', blockId: 'b1', details: { followUpDays: 6 } })] };

function renderSemana(f: Fixture, over: Partial<SemanaDeps> = {}) {
  const deps: SemanaDeps = {
    loadWeek: async () => ({ plan: null, activities: [], blocks: f.blocks, contexts: {} }),
    loadTemplate: async () => f.template,
    saveWeek: vi.fn().mockResolvedValue({ id: 'p', week_start: '2026-12-07', version: 1 }),
    generateWeek: vi.fn().mockResolvedValue({ count: 0 }),
    ...over,
  };
  render(<SemanaScreen weekStart="2026-12-07" deps={deps} />);
  return deps;
}

// Colocar = tocar la etiqueta de la bandeja y después el día (mismo manejador que el arrastre con el dedo).
async function keyboardDrag(source: HTMLElement, target: HTMLElement) {
  await userEvent.click(source);
  await userEvent.click(target);
}

test('arrastrar CrossFit al martes crea la etiqueta sin hora visible', async () => {
  renderSemana(EMPTY_WEEK);
  await keyboardDrag(await screen.findByRole('button', { name: 'CrossFit' }), screen.getByTestId('day-2026-12-08'));
  const day = within(screen.getByTestId('day-2026-12-08'));
  expect(day.getByText('CrossFit')).toBeVisible();
  expect(day.queryByText('07:00')).toBeNull();
  expect(day.getByRole('button', { name: 'Detalles de CrossFit' })).toBeVisible();
});

test('ⓘ de cirugía: dejar 0 días de seguimiento devuelve el Trabajo al viernes', async () => {
  renderSemana(WEEK_WITH_SURGERY_WED);
  expect(await within(await screen.findByTestId('day-2026-12-11')).findByText(/seguimiento/)).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Detalles de Cirugía experimental' }));
  for (let i = 0; i < 6; i++) await userEvent.click(screen.getByRole('button', { name: 'Menos días' }));
  await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
  const fri = within(screen.getByTestId('day-2026-12-11'));
  expect(fri.queryByText(/seguimiento/)).toBeNull();
  expect(fri.getByText('Trabajo')).toBeVisible();
});

test('Festivo convive con CrossFit', async () => {
  renderSemana(TEMPLATE_WEEK);
  await keyboardDrag(await screen.findByRole('button', { name: 'Festivo' }), screen.getByTestId('day-2026-12-08'));
  const d = within(screen.getByTestId('day-2026-12-08'));
  expect(d.getByText('Festivo')).toBeVisible();
  expect(d.getByText('CrossFit')).toBeVisible();
});

test('Generar semana guarda y muestra el número de avisos', async () => {
  const gen = vi.fn().mockResolvedValue({ count: 42 });
  const deps = renderSemana(TEMPLATE_WEEK, { generateWeek: gen });
  await userEvent.click(await screen.findByRole('button', { name: /Generar semana/ }));
  expect(await screen.findByText('Semana lista · 42 avisos programados')).toBeVisible();
  expect(deps.saveWeek).toHaveBeenCalledWith('2026-12-07', expect.any(Array), {});
  expect(gen).toHaveBeenCalledWith('2026-12-07');
});

test('una cirugía arrastrada se guarda como cabecera con 6 días de seguimiento', async () => {
  const deps = renderSemana(EMPTY_WEEK);
  await keyboardDrag(await screen.findByRole('button', { name: 'Cirugía' }), screen.getByTestId('day-2026-12-09'));
  await userEvent.click(screen.getByRole('button', { name: /Generar semana/ }));
  const saved = (deps.saveWeek as ReturnType<typeof vi.fn>).mock.calls[0][1] as Activity[];
  expect(saved.filter(x => x.kind === 'cirugia')).toEqual([expect.objectContaining({ day: '2026-12-09', details: expect.objectContaining({ followUpDays: 6 }) })]);
});

test('repaso de la semana que acaba antes de planificar la siguiente', async () => {
  const loadReview = vi.fn(async () => ({
    sleepAvgMin: 410, sleepNights: 5, trainingsDone: 4, trainingsPlanned: 5, personsContacted: 2, meTimeCount: 1,
    supplementsTaken: 6, supplementsExpected: 7, weight: { avgKg: 78.3, prevAvgKg: 78, pctPerWeek: 0.38, status: 'en_rango' as const },
  }));
  renderSemana(TEMPLATE_WEEK, { loadReview });
  expect(await screen.findByText('Repaso de la semana')).toBeVisible();
  expect(loadReview).toHaveBeenCalledWith('2026-11-30');
  expect(screen.getByText('6 h 50')).toBeVisible();
  expect(screen.getByText('4 de 5')).toBeVisible();
  expect(screen.getByText('6 de 7')).toBeVisible();
  expect(screen.getByText('+0,38 %')).toBeVisible();
});

test('sin datos de Salud el repaso lo dice en vez de mostrar ceros', async () => {
  renderSemana(TEMPLATE_WEEK, { loadReview: async () => ({
    sleepAvgMin: null, sleepNights: 0, trainingsDone: null, trainingsPlanned: 5, personsContacted: 0, meTimeCount: 0,
    supplementsTaken: 0, supplementsExpected: 0, weight: null,
  }) });
  expect(await screen.findByText('Repaso de la semana')).toBeVisible();
  expect(screen.getAllByText('sin datos').length).toBeGreaterThanOrEqual(2);
});

test('«Lo que dicen tus datos» muestra los patrones con su solidez y en cuántos días se basan', async () => {
  const loadPatterns = vi.fn(async () => ({ daysWithData: 60, insights: [
    { id: 'cafeina_tarde', text: 'Los días con cafeína después de las 14:00 duermes 40 min menos esa noche (30 días).', diff: -40, nWith: 12, nWithout: 18, strength: 'probable' as const },
    { id: 'entreno', text: 'La mañana después de entrenar tu VFC es 4 ms más baja (40 días).', diff: -4, nWith: 20, nWithout: 20, strength: 'indicio' as const },
  ] }));
  renderSemana(TEMPLATE_WEEK, { loadPatterns });
  expect(await screen.findByText('Lo que dicen tus datos')).toBeVisible();
  expect(loadPatterns).toHaveBeenCalled();
  expect(screen.getByText(/duermes 40 min menos/)).toBeVisible();
  expect(screen.getByText('Probable')).toBeVisible();
  expect(screen.getByText('Indicio')).toBeVisible();
  expect(screen.getByText(/60 días de datos/)).toBeVisible();
});

test('con pocos datos dice cuánto lleva aprendiendo', async () => {
  renderSemana(TEMPLATE_WEEK, { loadPatterns: async () => ({ daysWithData: 5, insights: [] }) });
  expect(await screen.findByText(/Llevo 5 días aprendiendo; con 14 empiezo a buscar patrones/)).toBeVisible();
});
