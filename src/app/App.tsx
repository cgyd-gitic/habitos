import type { ReactNode } from 'react';
import { TabBar } from './TabBar';
import { useHashRoute } from './useHashRoute';
import './theme.css';

function Proximamente({ title }: { title: string }) {
  return (
    <main className="screen">
      <h1 className="title">{title}</h1>
      <div className="placeholder">Próximamente</div>
    </main>
  );
}

export interface Screens { hoy?: ReactNode; semana?: ReactNode; ajustes?: ReactNode }

export default function App({ screens = {} }: { screens?: Screens }) {
  const route = useHashRoute();
  const tab = route.split('/')[0];
  let content: ReactNode;
  switch (tab) {
    case 'semana': content = screens.semana ?? <Proximamente title="Semana" />; break;
    case 'entreno': content = <Proximamente title="Entreno" />; break;
    case 'cuerpo': content = <Proximamente title="Cuerpo" />; break;
    case 'despensa': content = <Proximamente title="Despensa" />; break;
    case 'ajustes': content = screens.ajustes ?? <Proximamente title="Ajustes" />; break;
    default: content = screens.hoy ?? <Proximamente title="Hoy" />;
  }
  return (
    <>
      {content}
      <TabBar current={tab === 'ajustes' ? 'hoy' : tab} />
    </>
  );
}
