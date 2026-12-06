import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import { SemanaScreen } from './semana/SemanaScreen';
import { isConfigured } from './data/supabase';
import { demoSemanaDeps } from './demo/demoDeps';

const demo = !isConfigured();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {demo && <div style={{ background: '#fff3d6', color: '#7a5300', fontSize: 12, padding: '6px 12px', textAlign: 'center' }}>Modo demostración · los datos no se guardan</div>}
    <App screens={{ semana: <SemanaScreen deps={demoSemanaDeps} /> }} />
  </StrictMode>,
);
