import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../public/service-worker.js', import.meta.url), 'utf8');

async function migrate(origin, scope, cacheState) {
  const events = {};
  const actions = [];
  const self = {
    location: new URL('service-worker.js', origin + scope),
    registration: {
      scope: origin + scope,
      unregister: async () => actions.push('unregister'),
    },
    addEventListener: (name, fn) => (events[name] = fn),
    skipWaiting: async () => actions.push('skipWaiting'),
    clients: {
      matchAll: async (options) => {
        assert.equal(options.type, 'window');
        assert.ok(!options.includeUncontrolled);
        return ['/', '/index.html?from=team#intro', '/lite/', '/admin/', '/schedule/'].map(
          (path) => ({ url: origin + path, navigate: async (url) => actions.push(url) }),
        );
      },
    },
  };
  const caches = {
    delete: async (key) => {
      actions.push(key);
      if (cacheState === 'blocked') throw new Error('Storage unavailable');
      return cacheState;
    },
  };
  runInNewContext(source, { self, caches, URL });
  assert.equal(events.fetch, undefined);
  for (const name of ['install', 'activate']) {
    await events[name]?.({ waitUntil: (promise) => promise });
  }
  return actions;
}

test('旧官网仅注销根作用域，精确清除旧缓存并保留首页参数', async () => {
  for (const origin of ['https://yqtfc.com', 'https://www.yqtfc.com']) {
    assert.deepEqual(await migrate(origin, '/', true), [
      'skipWaiting',
      'workbox-precache-v2-' + origin + '/',
      'unregister',
      origin + '/',
      origin + '/index.html?from=team#intro',
    ]);
    assert.deepEqual(await migrate(origin, '/lite/', true), []);
  }
});

test('无缓存或缓存不可用时仍注销，不重复刷新', async () => {
  for (const state of [false, 'blocked']) {
    assert.deepEqual(await migrate('https://yqtfc.com', '/', state), [
      'skipWaiting',
      'workbox-precache-v2-https://yqtfc.com/',
      'unregister',
    ]);
  }
});
