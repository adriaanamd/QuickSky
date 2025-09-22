const CACHE_NAME = 'weather-pwa-v1';
const urlsToCache = [
  '/',
  '/static/js/bundle.js',
  '/static/css/main.css',
  '/manifest.json',
  'https://api.openweathermap.org/img/wn/01d@2x.png',
  'https://api.openweathermap.org/img/wn/01n@2x.png',
  'https://api.openweathermap.org/img/wn/02d@2x.png',
  'https://api.openweathermap.org/img/wn/02n@2x.png',
  'https://api.openweathermap.org/img/wn/03d@2x.png',
  'https://api.openweathermap.org/img/wn/03n@2x.png',
  'https://api.openweathermap.org/img/wn/04d@2x.png',
  'https://api.openweathermap.org/img/wn/04n@2x.png',
  'https://api.openweathermap.org/img/wn/09d@2x.png',
  'https://api.openweathermap.org/img/wn/09n@2x.png',
  'https://api.openweathermap.org/img/wn/10d@2x.png',
  'https://api.openweathermap.org/img/wn/10n@2x.png',
  'https://api.openweathermap.org/img/wn/11d@2x.png',
  'https://api.openweathermap.org/img/wn/11n@2x.png',
  'https://api.openweathermap.org/img/wn/13d@2x.png',
  'https://api.openweathermap.org/img/wn/13n@2x.png',
  'https://api.openweathermap.org/img/wn/50d@2x.png',
  'https://api.openweathermap.org/img/wn/50n@2x.png'
];

// Install event
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('Opened cache');
        return cache.addAll(urlsToCache);
      })
  );
});

// Fetch event
self.addEventListener('fetch', (event) => {
  event.respondWith(
    caches.match(event.request)
      .then((response) => {
        // Return cached version or fetch from network
        if (response) {
          return response;
        }
        
        // Clone the request because it's a one time use stream
        const fetchRequest = event.request.clone();
        
        return fetch(fetchRequest).then((response) => {
          // Check if we received a valid response
          if (!response || response.status !== 200 || response.type !== 'basic') {
            return response;
          }
          
          // Clone the response because it's a one time use stream
          const responseToCache = response.clone();
          
          caches.open(CACHE_NAME)
            .then((cache) => {
              cache.put(event.request, responseToCache);
            });
          
          return response;
        }).catch(() => {
          // Return offline fallback if network fails
          if (event.request.destination === 'document') {
            return caches.match('/');
          }
        });
      })
  );
});

// Activate event
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            console.log('Deleting old cache:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
});

// Handle background sync for offline functionality
self.addEventListener('sync', (event) => {
  if (event.tag === 'background-sync') {
    event.waitUntil(
      // Perform background sync operations
      console.log('Background sync performed')
    );
  }
});

// Handle push notifications
self.addEventListener('push', (event) => {
  if (event.data) {
    const data = event.data.json();
    const options = {
      body: data.body,
      icon: '/icon-192x192.png',
      badge: '/icon-192x192.png',
      vibrate: [100, 50, 100],
      data: {
        dateOfArrival: Date.now(),
        primaryKey: 1
      }
    };
    
    event.waitUntil(
      self.registration.showNotification(data.title, options)
    );
  }
});

// Handle notification clicks
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  
  event.waitUntil(
    clients.openWindow('/')
  );
});