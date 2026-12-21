// sw.js — service worker bs-creator: кэш оболочки для офлайн-режима.
// Стратегия: навигация — сеть с откатом в кэш; ресурсы — stale-while-revalidate.
// После изменения файлов поднимите версию кэша (CACHE), чтобы клиенты обновились.

const CACHE = "bs-creator-shell-v2";

const SHELL = [
  "./",
  "./index.html",
  "./css/main.css",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./js/main.js",
  "./js/model.js",
  "./js/layout.js",
  "./js/render.js",
  "./js/interactions.js",
  "./js/panels.js",
  "./js/io.js",
  "./js/icons.js",
  "./js/i18n.js",
  "./js/scene-style.js",
  "./js/svg-export.js",
  "./js/templates.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Навигация: свежая страница из сети, при офлайне — сохранённая копия.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() => caches.match("./index.html").then((cached) => cached || Response.error()))
    );
    return;
  }

  // Ресурсы: отдаём из кэша сразу, сеть обновляет копию в фоне.
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      }).catch(() => cached);
      return cached || network;
    })
  );
});