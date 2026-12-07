// Genera los Atajos «Hábitos · Salud» y «Hábitos · Entrenos» como plist XML (sin secretos: el token se pide al añadirlos).
// Uso: node tools/build-shortcut.mjs <project-ref> <carpeta-salida>
// Después: plutil -convert binary1 y `shortcuts sign --mode anyone` (ver docs/atajo-salud.md).
import { writeFileSync, mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const [ref, outDir = 'atajos'] = process.argv.slice(2);
if (!ref) { console.error('Falta el project ref'); process.exit(1); }
const URL = `https://${ref}.supabase.co/functions/v1/ingest-health`;
const OBJ = '￼';

// ---------- plist XML ----------
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function plist(v, ind = '') {
  const i2 = ind + '\t';
  if (v === true) return `${ind}<true/>`;
  if (v === false) return `${ind}<false/>`;
  if (typeof v === 'number') return Number.isInteger(v) ? `${ind}<integer>${v}</integer>` : `${ind}<real>${v}</real>`;
  if (typeof v === 'string') return `${ind}<string>${esc(v)}</string>`;
  if (Array.isArray(v)) return v.length ? `${ind}<array>\n${v.map(x => plist(x, i2)).join('\n')}\n${ind}</array>` : `${ind}<array/>`;
  const keys = Object.keys(v);
  return keys.length ? `${ind}<dict>\n${keys.map(k => `${i2}<key>${esc(k)}</key>\n${plist(v[k], i2)}`).join('\n')}\n${ind}</dict>` : `${ind}<dict/>`;
}
const doc = root => `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n${plist(root)}\n</plist>\n`;

// ---------- piezas de Atajos ----------
const U = () => randomUUID().toUpperCase();
const out = (uuid, name) => ({ Type: 'ActionOutput', OutputUUID: uuid, OutputName: name });
const repeatItem = (prop, iso) => ({
  Type: 'Variable', VariableName: 'Repeat Item',
  Aggrandizements: [
    { Type: 'WFPropertyVariableAggrandizement', PropertyName: prop },
    ...(iso ? [{ Type: 'WFDateFormatVariableAggrandizement', WFDateFormatStyle: 'ISO 8601', WFISO8601IncludeTime: true }] : []),
  ],
});
/** Texto con variables: parts = ['literal', {variable}, 'literal', …]. Los rangos cuentan en UTF-16. */
function tokens(parts) {
  let string = ''; const attachmentsByRange = {};
  for (const p of parts) {
    if (typeof p === 'string') string += p;
    else { attachmentsByRange[`{${string.length}, 1}`] = p; string += OBJ; }
  }
  return { Value: { string, attachmentsByRange }, WFSerializationType: 'WFTextTokenString' };
}
const action = (id, params) => ({ WFWorkflowActionIdentifier: id, WFWorkflowActionParameters: params });

/** Copia exacta de la acción que crea el iPhone: filtro de tipo + «fecha de inicio en los últimos N días» + unidad. */
function findSamples(uuid, type, { groupByDay, days, unit }) {
  return action('is.workflow.actions.filter.health.quantity', {
    UUID: uuid,
    WFContentItemFilter: {
      Value: {
        WFActionParameterFilterPrefix: 1, WFContentPredicateBoundedDate: false,
        WFActionParameterFilterTemplates: [
          { Bounded: true, Operator: 4, Values: { Enumeration: { Value: type, WFSerializationType: 'WFStringSubstitutableState' } }, Removable: false, Property: 'Type' },
          { Property: 'Start Date', Operator: 1001, Values: { Unit: 16, Number: String(days) }, Removable: false, Bounded: true },
        ],
      },
      WFSerializationType: 'WFContentPredicateTableTemplate',
    },
    ...(unit ? { WFHKSampleFilteringUnit: unit } : {}),
    ...(groupByDay ? { WFHKSampleFilteringGroupBy: 'Day', WFHKSampleFilteringFillMissing: false } : {}),
  });
}
/** Repetir con cada muestra → una línea de texto por muestra. Devuelve [acciones, uuid de «Resultados»]. */
function repeatLines(inputUUID, lineParts) {
  const group = U(), end = U(), text = U();
  return [[
    action('is.workflow.actions.repeat.each', { GroupingIdentifier: group, WFControlFlowMode: 0, WFInput: { Value: out(inputUUID, 'Health Samples'), WFSerializationType: 'WFTextTokenAttachment' } }),
    action('is.workflow.actions.gettext', { UUID: text, WFTextActionText: tokens(lineParts) }),
    action('is.workflow.actions.repeat.each', { GroupingIdentifier: group, WFControlFlowMode: 2, UUID: end }),
  ], end];
}

function shortcut(name, blocks) {
  const tokenUUID = U(), bodyUUID = U(), urlUUID = U();
  const actions = [
    action('is.workflow.actions.comment', { WFCommentActionText: `${name}: lee Apple Salud y lo envía a la app Hábitos. El token se pide al añadir el atajo.` }),
    action('is.workflow.actions.gettext', { UUID: tokenUUID, WFTextActionText: '' }),
  ];
  const results = [];
  for (const b of blocks) {
    const f = U();
    actions.push(findSamples(f, b.type, b));
    const [acts, end] = repeatLines(f, b.line);
    actions.push(...acts); results.push(end);
  }
  const bodyParts = ['habitos-v1'];
  for (const r of results) bodyParts.push('\n', out(r, 'Repeat Results'));
  actions.push(action('is.workflow.actions.gettext', { UUID: bodyUUID, WFTextActionText: tokens(bodyParts) }));
  actions.push(action('is.workflow.actions.downloadurl', {
    UUID: urlUUID, WFURL: URL, WFHTTPMethod: 'POST', ShowHeaders: true, WFHTTPBodyType: 'File',
    WFRequestVariable: { Value: out(bodyUUID, 'Text'), WFSerializationType: 'WFTextTokenAttachment' },
    WFHTTPHeaders: {
      Value: { WFDictionaryFieldValueItems: [
        { WFItemType: 0, WFKey: tokens(['Authorization']), WFValue: tokens(['Bearer ', out(tokenUUID, 'Text')]) },
        { WFItemType: 0, WFKey: tokens(['Content-Type']), WFValue: tokens(['text/plain; charset=utf-8']) },
      ] },
      WFSerializationType: 'WFDictionaryFieldValue',
    },
  }));
  actions.push(action('is.workflow.actions.notification', { WFNotificationActionTitle: 'Hábitos', WFNotificationActionBody: tokens([out(urlUUID, 'Contents of URL')]) }));
  return {
    WFWorkflowClientVersion: '2607.0.2', WFWorkflowMinimumClientVersion: 900, WFWorkflowMinimumClientVersionString: '900',
    WFWorkflowIcon: { WFWorkflowIconStartColor: 431817727, WFWorkflowIconGlyphNumber: 59446 },
    WFWorkflowImportQuestions: [{ ActionIndex: 1, Category: 'Parameter', DefaultValue: '', ParameterKey: 'WFTextActionText', Text: 'Pega tu token de Hábitos' }],
    WFWorkflowInputContentItemClasses: [], WFWorkflowOutputContentItemClasses: [], WFWorkflowTypes: [], WFQuickActionSurfaces: [],
    WFWorkflowHasShortcutInputVariables: false, WFWorkflowHasOutputFallback: false,
    WFWorkflowActions: actions,
  };
}

const q = (metric, type, unit) => ({ type, unit, groupByDay: true, days: 7, line: [`q|${metric}|`, repeatItem('Start Date', true), '|', repeatItem('Value')] });
const salud = shortcut('Hábitos · Salud', [
  q('steps', 'Steps', 'count'), q('rhr', 'Resting Heart Rate', 'count/min'), q('hrv', 'Heart Rate Variability'), q('weight', 'Weight', 'kg'), q('fat', 'Body Fat Percentage'), q('active', 'Active Energy', 'kcal'), q('exercise', 'Exercise Time', 'min'),
  { type: 'Sleep', groupByDay: false, days: 2, line: ['s|', repeatItem('Start Date', true), '|', repeatItem('End Date', true), '|', repeatItem('Value')] },
]);
// Entrenos: «Buscar muestras de salud» no ofrece el tipo Entrenamientos en iOS; se dejan para otra vía.

mkdirSync(outDir, { recursive: true });
writeFileSync(`${outDir}/Habitos-Salud.xml.plist`, doc(salud));
console.log('ok', outDir);
