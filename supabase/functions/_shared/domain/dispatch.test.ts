import { selectDue, handleSendResult, type NotifRow } from './dispatch.ts';

const at = (hhmm: string) => `2026-12-08T${hhmm}:00.000Z`;
const row = (hhmm: string, kind = 'agua'): NotifRow => ({ id: `${hhmm}-${kind}`, user_id: 'u', fire_at: at(hhmm), kind, title: 't', body: 'b', data: {}, status: 'sending' });

test('selectDue: solo vencidos y no más de 30 min de retraso', () => {
  const r = selectDue([row('09:00'), row('09:40'), row('10:10')], at('10:00'), null);
  expect(r.send.map(x => x.fire_at)).toEqual([at('09:40')]);
  expect(r.cancel.map(x => x.fire_at)).toEqual([at('09:00')]);
  expect(r.release.map(x => x.fire_at)).toEqual([at('10:10')]);
});

test('snooze: descarta agua y comida, mantiene el resto', () => {
  const r = selectDue([row('09:55', 'agua'), row('09:55', 'persona'), row('09:56', 'comida')], at('10:00'), at('12:00'));
  expect(r.send.map(x => x.kind)).toEqual(['persona']);
  expect(r.cancel.map(x => x.kind).sort()).toEqual(['agua', 'comida']);
});

test('snooze vencido no afecta', () => {
  const r = selectDue([row('09:55', 'agua')], at('10:00'), at('09:00'));
  expect(r.send).toHaveLength(1);
});

test('410 elimina la suscripción', () => expect(handleSendResult(410)).toBe('drop_subscription'));
test('404 elimina la suscripción', () => expect(handleSendResult(404)).toBe('drop_subscription'));
test('201 es enviado', () => expect(handleSendResult(201)).toBe('sent'));
test('500 marca failed sin borrar', () => expect(handleSendResult(500)).toBe('failed'));

test('los tipos desactivados en Ajustes se cancelan aunque ya estuvieran programados', () => {
  const r = selectDue([row('09:55', 'pausa'), row('09:56', 'agua')], at('10:00'), null, ['pausa']);
  expect(r.send.map(x => x.kind)).toEqual(['agua']);
  expect(r.cancel.map(x => x.kind)).toEqual(['pausa']);
});

test('un recordatorio de persona se cancela si ya la marcaste como «Hecho»', () => {
  const p = { ...row('09:55', 'persona'), data: { personId: 'p1' } };
  const q = { ...row('09:56', 'persona'), data: { personId: 'p2' } };
  const r = selectDue([p, q], at('10:00'), null, [], new Set(['p1']));
  expect(r.cancel.map(x => x.data.personId)).toEqual(['p1']);
  expect(r.send.map(x => x.data.personId)).toEqual(['p2']);
});
