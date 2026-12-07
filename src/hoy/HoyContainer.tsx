import { useCallback, useEffect, useState } from 'react';
import { format } from 'date-fns';
import { HoyScreen } from './HoyScreen';
import { composeHoyData, type HoyRaw } from '../data/hoyRepo';
import type { Mismatch } from '@domain/today.ts';

export interface HoySource {
  loadRaw(day: string): Promise<HoyRaw>;
  acceptMove(raw: HoyRaw, m: Mismatch): Promise<void>;
  addDrink(day: string, drinkId: string): Promise<void>;
  markSupplement(day: string, supplementId: string): Promise<void>;
  markContacted(personId: string): Promise<void>;
  snooze?(): Promise<void>;
  ask?(question: string): Promise<string>;
}

export function HoyContainer({ source, day = format(new Date(), 'yyyy-MM-dd') }: { source: HoySource; day?: string }) {
  const [raw, setRaw] = useState<HoyRaw | null>(null);
  const [error, setError] = useState('');
  const reload = useCallback(() => source.loadRaw(day).then(setRaw).catch(e => setError((e as Error).message)), [source, day]);
  useEffect(() => { void reload(); }, [reload]);
  useEffect(() => {
    const on = () => { if (document.visibilityState === 'visible') void reload(); };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [reload]);

  if (error) return <main className="screen"><p className="muted">No se pudo cargar: {error}</p></main>;
  if (!raw) return <main className="screen"><p className="muted">Cargando…</p></main>;
  return (
    <HoyScreen key={raw.day + raw.waterLogs.length} data={composeHoyData(raw)} deps={{
      acceptMove: async m => { await source.acceptMove(raw, m); await reload(); },
      enqueueDrink: id => source.addDrink(day, id),
      markSupplement: id => source.markSupplement(day, id),
      markContacted: id => source.markContacted(id),
      snooze: source.snooze ? () => source.snooze!() : undefined,
      ask: source.ask ? q => source.ask!(q) : undefined,
    }} />
  );
}
