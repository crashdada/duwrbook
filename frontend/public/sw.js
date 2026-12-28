// 轻量 Service Worker：满足 PWA 桌面应用安装规范，网络优先策略确保随时加载最新版本
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', () => {
  // 直接走浏览器默认网络请求，避免局域网更新后缓存旧版本
});
