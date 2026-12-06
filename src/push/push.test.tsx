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

describe('syncPush', () => {
  const env = (over: Partial<import('./subscribe').PushSyncEnv> = {}) => ({
    permission: 'granted' as NotificationPermission,
    getSubscription: vi.fn(async () => null as PushSubscription | null),
    createSubscription: vi.fn(async () => ({ endpoint: 'https://push/new', toJSON: () => ({ keys: { p256dh: 'p', auth: 'a' } }) }) as unknown as PushSubscription),
    save: vi.fn(async () => {}),
    ...over,
  });

  test('con permiso concedido y sin suscripción, se vuelve a suscribir y la guarda', async () => {
    const { syncPush } = await import('./subscribe');
    const e = env();
    expect(await syncPush(e)).toBe(true);
    expect(e.createSubscription).toHaveBeenCalled();
    expect(e.save).toHaveBeenCalledWith({ endpoint: 'https://push/new', p256dh: 'p', auth: 'a' });
  });

  test('con suscripción existente la vuelve a guardar (por si el servidor la borró tras un 410)', async () => {
    const { syncPush } = await import('./subscribe');
    const sub = { endpoint: 'https://push/old', toJSON: () => ({ keys: { p256dh: 'p', auth: 'a' } }) } as unknown as PushSubscription;
    const e = env({ getSubscription: vi.fn(async () => sub) });
    await syncPush(e);
    expect(e.createSubscription).not.toHaveBeenCalled();
    expect(e.save).toHaveBeenCalledWith({ endpoint: 'https://push/old', p256dh: 'p', auth: 'a' });
  });

  test('sin permiso no hace nada', async () => {
    const { syncPush } = await import('./subscribe');
    const e = env({ permission: 'default' });
    expect(await syncPush(e)).toBe(false);
    expect(e.save).not.toHaveBeenCalled();
  });
});
