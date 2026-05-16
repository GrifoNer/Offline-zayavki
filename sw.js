const CACHE_NAME = 'offline-tickets-v2';
const STATIC_ASSETS = [
    '/',
    '/index.html',
    '/style.css',
    '/app.js',
    '/manifest.json'
];

// Установка Service Worker
self.addEventListener('install', event => {
    console.log('SW: Установка');
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => {
                console.log('SW: Кэшируем файлы');
                return cache.addAll(STATIC_ASSETS);
            })
            .then(() => self.skipWaiting())
    );
});

// Активация Service Worker
self.addEventListener('activate', event => {
    console.log('SW: Активация');
    event.waitUntil(
        caches.keys().then(keys => {
            return Promise.all(
                keys.filter(key => key !== CACHE_NAME)
                    .map(key => {
                        console.log('SW: Удаляем старый кэш', key);
                        return caches.delete(key);
                    })
            );
        }).then(() => {
            console.log('SW: Готов к работе');
            return self.clients.claim();
        })
    );
});

// Перехват запросов - ПОЛНОСТЬЮ ПЕРЕРАБОТАНО
self.addEventListener('fetch', event => {
    const url = new URL(event.request.url);
    
    // API запросы - НЕ ПЕРЕХВАТЫВАЕМ, пропускаем как есть
    if (url.pathname.startsWith('/api/')) {
        // Просто пропускаем запрос, не используя respondWith
        return;
    }
    
    // Для всех остальных запросов - пробуем кэш, потом сеть
    event.respondWith(
        caches.match(event.request)
            .then(cachedResponse => {
                // Возвращаем из кэша если есть
                if (cachedResponse) {
                    return cachedResponse;
                }
                
                // Иначе запрашиваем из сети
                return fetch(event.request)
                    .then(networkResponse => {
                        // Кэшируем только успешные ответы
                        if (networkResponse && networkResponse.status === 200) {
                            const responseToCache = networkResponse.clone();
                            caches.open(CACHE_NAME)
                                .then(cache => {
                                    cache.put(event.request, responseToCache);
                                })
                                .catch(err => console.error('SW: Ошибка кэширования', err));
                        }
                        return networkResponse;
                    })
                    .catch(error => {
                        console.error('SW: Ошибка сети', error);
                        // Возвращаем страницу офлайн для навигационных запросов
                        if (event.request.mode === 'navigate') {
                            return caches.match('/index.html');
                        }
                        return new Response('Офлайн режим', { status: 503 });
                    });
            })
    );
});