export interface InstallEnv { ios: boolean; standalone: boolean }

export const detectInstallEnv = (): InstallEnv => ({
  ios: /iPhone|iPad|iPod/.test(navigator.userAgent),
  standalone: window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true,
});

/** En iPhone los avisos solo funcionan con la app añadida a la pantalla de inicio. */
export function InstallHint({ env = detectInstallEnv() }: { env?: InstallEnv }) {
  if (!env.ios || env.standalone) return null;
  return (
    <div className="card" style={{ border: '1.5px solid var(--acc)' }}>
      <div className="t" style={{ color: 'var(--acc-ink)' }}>Instala la app</div>
      <p style={{ fontSize: 14, lineHeight: 1.45 }}>
        En Safari toca <b>Compartir</b> (□↑) y después <b>«Añadir a pantalla de inicio»</b>. Abre la app desde el icono para activar los avisos.
      </p>
    </div>
  );
}
