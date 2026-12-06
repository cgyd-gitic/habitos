import { render, screen } from '@testing-library/react';
import { urlBase64ToUint8Array, subscriptionRow } from './subscribe';
import { InstallHint } from './InstallHint';

test('convierte la clave VAPID base64url a bytes', () => {
  expect(Array.from(urlBase64ToUint8Array('AQID'))).toEqual([1, 2, 3]);
  expect(Array.from(urlBase64ToUint8Array('-_8'))).toEqual([251, 255]);
});

test('subscriptionRow extrae endpoint y claves', () => {
  const sub = { toJSON: () => ({ endpoint: 'https://push.example/abc', keys: { p256dh: 'P', auth: 'A' } }) } as unknown as PushSubscription;
  expect(subscriptionRow(sub)).toEqual({ endpoint: 'https://push.example/abc', p256dh: 'P', auth: 'A' });
});

test('InstallHint aparece en iPhone fuera de la pantalla de inicio', () => {
  render(<InstallHint env={{ ios: true, standalone: false }} />);
  expect(screen.getByText(/Añadir a pantalla de inicio/)).toBeVisible();
});

test('InstallHint no aparece si ya está instalada', () => {
  const { container } = render(<InstallHint env={{ ios: true, standalone: true }} />);
  expect(container).toBeEmptyDOMElement();
});
