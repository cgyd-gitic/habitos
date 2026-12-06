import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import { SemanaScreen } from './semana/SemanaScreen';
import { HoyContainer } from './hoy/HoyContainer';
import { AjustesScreen } from './ajustes/AjustesScreen';
import { SettingsGate } from './ajustes/Onboarding';
import { AuthGate } from './data/auth';
import { isConfigured } from './data/supabase';
import { startAutoFlush } from './data/offlineQueue';
import { liveDeps } from './data/liveDeps';
import { demoSemanaDeps, demoHoySource, demoAjustesDeps } from './demo/demoDeps';

const root = createRoot(document.getElementById('root')!);

if (isConfigured()) {
  const deps = liveDeps();
  startAutoFlush(deps.send);
  root.render(
    <StrictMode>
      <AuthGate>
        <SettingsGate deps={deps.ajustes}>
          <App screens={{
            hoy: <HoyContainer source={deps.hoy} />,
            semana: <SemanaScreen deps={deps.semana} />,
            ajustes: <AjustesScreen deps={deps.ajustes} />,
          }} />
        </SettingsGate>
      </AuthGate>
    </StrictMode>,
  );
} else {
  root.render(
    <StrictMode>
      <div style={{ background: '#fff3d6', color: '#7a5300', fontSize: 12, padding: '6px 12px', textAlign: 'center' }}>Modo demostración · los datos no se guardan</div>
      <App screens={{
        hoy: <HoyContainer source={demoHoySource} />,
        semana: <SemanaScreen deps={demoSemanaDeps} />,
        ajustes: <AjustesScreen deps={demoAjustesDeps} />,
      }} />
    </StrictMode>,
  );
}
