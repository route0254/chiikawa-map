"use strict";

const CACHE_VERSION =
  "chiikatsu-map-v20261203-seasonal-2";
const CORE_CACHE =
  CACHE_VERSION + "-core";
const RUNTIME_CACHE =
  CACHE_VERSION + "-runtime";

const CORE_FILES = [
  "./",
  "./index.html",
  "./official.html",
  "./collaborations.html",
  "./nagano.html",
  "./journal.html",
  "./official-links.html",
  "./privacy.html",
  "./terms.html",
  "./offline.html",
  "./style.css",
  "./theme.css",
  "./assets/site-route.svg",
  "./official.css",
  "./collaborations.css",
  "./nagano.css",
  "./journal.css",
  "./official-links.css",
  "./legal.css",
  "./app.js",
  "./brand-utils.js",
  "./recent-utils.js",
  "./data/added-dates.json",
  "./official.js",
  "./collaborations.js",
  "./nagano.js",
  "./journal.js",
  "./calendar-utils.js",
  "./journal-export-utils.js",
  "./location-utils.js",
  "./cloud-sync-loader.js",
  "./cloud-sync-ui.js",
  "./cloud-sync-merge.js",
  "./pwa.js",
  "./seasonal-banner.js",
  "./seven-chiikawa.html",
  "./manifest.webmanifest",
  "./favicon.svg",
  "./assets/app-icon-192.png",
  "./assets/app-icon-512.png",
  "./data/official-spots.json",
  "./data/collaborations-current.json",
  "./data/collaborations-archive.json",
  "./data/nagano-spots.json",
  "./data/nagano-history.json",
  "./data/community-spots.json",
  "./data/site-meta.json"
];

self.addEventListener(
  "install",
  event => {
    event.waitUntil(
      caches.open(CORE_CACHE)
        .then(cache =>
          cache.addAll(CORE_FILES)
        )
    );
    self.skipWaiting();
  }
);

self.addEventListener(
  "activate",
  event => {
    event.waitUntil(
      caches.keys()
        .then(keys =>
          Promise.all(
            keys
              .filter(key =>
                key.startsWith("chiikatsu-map-") &&
                ![
                  CORE_CACHE,
                  RUNTIME_CACHE
                ].includes(key)
              )
              .map(key => caches.delete(key))
          )
        )
        .then(() => self.clients.claim())
    );
  }
);

function isDataRequest(url) {
  return url.origin === self.location.origin &&
    url.pathname.includes("/data/") &&
    url.pathname.endsWith(".json");
}

function isCloudConfigRequest(url) {
  return url.origin === self.location.origin &&
    url.pathname.endsWith(
      "/firebase-config.json"
    );
}

async function networkFirst(request) {
  const cache = await caches.open(
    RUNTIME_CACHE
  );

  try {
    const response = await fetch(request);
    if (response.ok) {
      await cache.put(
        request,
        response.clone()
      );
    }
    return response;
  } catch (error) {
    const cached =
      await caches.match(request);
    if (cached) {
      return cached;
    }
    throw error;
  }
}

async function matchLocalAsset(request, url) {
  const cached = await caches.match(request);
  if (cached || !/\.(?:js|css)$/.test(url.pathname)) {
    return cached;
  }

  // The current core cache precaches unversioned files; HTML uses versioned URLs.
  const core = await caches.open(CORE_CACHE);
  return core.match(url.pathname, { ignoreSearch: true });
}

self.addEventListener(
  "fetch",
  event => {
    const request = event.request;

    if (request.method !== "GET") {
      return;
    }

    const url = new URL(request.url);

    if (url.origin !== self.location.origin) {
      return;
    }

    if (request.mode === "navigate") {
      event.respondWith(
        networkFirst(request).catch(
          () => caches.match("./offline.html")
        )
      );
      return;
    }

    if (
      isDataRequest(url) ||
      isCloudConfigRequest(url)
    ) {
      event.respondWith(
        networkFirst(request)
      );
      return;
    }

    event.respondWith(
      matchLocalAsset(request, url)
        .then(cached => {
          if (cached) {
            return cached;
          }

          return fetch(request)
            .then(response => {
              if (response.ok) {
                const copy =
                  response.clone();
                caches.open(RUNTIME_CACHE)
                  .then(cache =>
                    cache.put(request, copy)
                  );
              }
              return response;
            });
        })
    );
  }
);
