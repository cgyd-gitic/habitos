export type Tab = 'hoy' | 'semana' | 'entreno' | 'cuerpo' | 'despensa';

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
      {TABS.map(t => (
        <a key={t.id} href={`#/${t.id}`} aria-current={current === t.id ? 'page' : undefined}>
          <i aria-hidden="true" />
          {t.label}
        </a>
      ))}
    </nav>
  );
}
