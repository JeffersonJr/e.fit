self.addEventListener('push', (event) => {
  let message = {};
  try { message = event.data ? event.data.json() : {}; } catch { message = { body: event.data?.text() ?? '' }; }
  event.waitUntil(self.registration.showNotification(message.title || 'e.fit', {
    body: message.body || 'Seu próximo passo está esperando.',
    icon: message.icon || '/icons/icon-192.png',
    badge: message.badge || '/icons/icon-192.png',
    data: message.data || { url: '/app' },
  }));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = event.notification.data?.url || '/app';
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
    const existing = windows.find((client) => 'focus' in client);
    return existing ? existing.navigate(target).then((client) => client.focus()) : clients.openWindow(target);
  }));
});
