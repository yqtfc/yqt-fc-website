// 保留旧 VuePress 的脚本地址，让回访浏览器能更新并注销根目录的离线应用。
// 新站不主动注册这个脚本，也不拦截请求。精简版有独立的 /lite/ 作用域。
const root = self.location.origin + '/';
if (self.registration.scope === root && self.location.pathname === '/service-worker.js') {
  self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()));
  self.addEventListener('activate', (event) => event.waitUntil(retireVuePress()));
}

async function retireVuePress() {
  // Workbox 4 用完整的注册作用域作为缓存名后缀，不能按前缀批量清理。
  const removed = await caches.delete('workbox-precache-v2-' + root).catch(() => false);
  const windows = await self.clients.matchAll({ type: 'window' });
  await self.registration.unregister();

  // 仅在实际清掉旧缓存后更新受控首页，避免重复刷新或打断后台编辑。
  if (!removed) return;
  const homepages = windows.filter((client) => {
    const url = new URL(client.url);
    return url.origin === self.location.origin && ['/', '/index.html'].includes(url.pathname);
  });
  await Promise.allSettled(homepages.map((client) => client.navigate(client.url)));
}
