import { describe, expect, it } from 'vitest';
import { buildCoachContext, parseQuestion } from './coach';

describe('parseQuestion', () => {
  it('recorta y acepta una pregunta normal', () => {
    expect(parseQuestion({ question: '  ¿Qué tal duermo?  ' })).toBe('¿Qué tal duermo?');
  });
  it('rechaza vacío, no texto y más de 2000 caracteres', () => {
    expect(parseQuestion({ question: '   ' })).toBeNull();
    expect(parseQuestion({ question: 42 })).toBeNull();
    expect(parseQuestion(null)).toBeNull();
    expect(parseQuestion({ question: 'a'.repeat(2001) })).toBeNull();
  });
});

describe('buildCoachContext', () => {
  it('resume perfil y días con datos, omitiendo campos vacíos', () => {
    const txt = buildCoachContext({
      today: '2026-12-07',
      profile: { sex: 'm', heightCm: 178, birthYear: 1990 },
      days: [
        { day: '2026-12-06', steps: 8000, sleep_min: null, rhr: null, hrv_ms: null, weight_kg: null, fat_pct: null, active_kcal: 420, exercise_min: 35 },
        { day: '2026-12-05', steps: 12000, sleep_min: 420, rhr: 52, hrv_ms: 61, weight_kg: 80.2, fat_pct: 18, active_kcal: null, exercise_min: null },
      ],
    });
    expect(txt).toContain('Hoy: 2026-12-07');
    expect(txt).toContain('hombre, 178 cm, 36 años');
    expect(txt).toContain('2026-12-06: pasos 8000 · energía activa 420 kcal · ejercicio 35 min');
    expect(txt).toContain('2026-12-05: pasos 12000 · sueño 7 h 0 min · FC reposo 52 · VFC 61 ms · peso 80,2 kg · grasa 18 %');
    expect(txt.indexOf('2026-12-05')).toBeLessThan(txt.indexOf('2026-12-06'));
  });
  it('dice que no hay datos si no los hay', () => {
    const txt = buildCoachContext({ today: '2026-12-07', profile: null, days: [] });
    expect(txt).toContain('Perfil: sin completar');
    expect(txt).toContain('Sin datos de salud en los últimos 14 días.');
  });
});
