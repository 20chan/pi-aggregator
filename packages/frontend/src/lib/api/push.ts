import { api } from './http';

const fromBase64Url = (text: string) => {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(
    atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4)),
    (c) => c.charCodeAt(0),
  );
};

export const pushSupported = () =>
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window;

export async function currentPushSubscription() {
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ?? null;
}

export async function enablePush() {
  if ((await Notification.requestPermission()) !== 'granted') {
    throw new Error('notifications are blocked for this site');
  }
  const registration = await navigator.serviceWorker.ready;
  const { publicKey } = await api<{ publicKey: string }>('/api/push/key');
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: fromBase64Url(publicKey),
  });
  await api<void>('/api/push/subscriptions', {
    method: 'POST',
    body: subscription.toJSON(),
  });
}

export async function disablePush() {
  const subscription = await currentPushSubscription();
  if (subscription) {
    await api<void>('/api/push/subscriptions/delete', {
      method: 'POST',
      body: { endpoint: subscription.endpoint },
    });
    await subscription.unsubscribe();
  }
}

export const testPush = () => api<void>('/api/push/test', { method: 'POST' });
