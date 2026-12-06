import { CalendarDays, Dumbbell, PersonStanding, ShoppingBasket, Sun, type LucideIcon } from 'lucide-react';

export type Tab = 'hoy' | 'semana' | 'entreno' | 'cuerpo' | 'despensa';

const ICONS: Record<Tab, LucideIcon> = { hoy: Sun, semana: CalendarDays, entreno: Dumbbell, cuerpo: PersonStanding, despensa: ShoppingBasket };

export const TABS: { id: Tab; label: string }[] = [
  { id: 'hoy', label: 'Hoy' },
  { id: 'semana', label: 'Semana' },
  { id: 'entreno', label: 'Entreno' },
  { id: 'cuerpo', label: 'Cuerpo' },
  { id: 'despensa', label: 'Despensa' },
];

export function TabBar({ current }: { current: string }) {
  return (
    <nav className="tabbar" aria-label="Secciones">
      {TABS.map(t => {
        const I = ICONS[t.id];
        return (
        <a key={t.id} href={`#/${t.id}`} aria-current={current === t.id ? 'page' : undefined}>
          <I size={22} strokeWidth={current === t.id ? 2.4 : 1.8} aria-hidden="true" />
          {t.label}
        </a>
        );
      })}
    </nav>
  );
}
