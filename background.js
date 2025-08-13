// background.js (MV3 service worker)

const API_FILTERS = {
  urls: ['https://stusapincde.melaleuca.net/ProductService.API/v1/categories*'],
  types: ['xmlhttprequest']
};

const lastCountryByTab = new Map();

function sendCountryToTab(tabId, country) {
  if (typeof tabId !== 'number' || tabId < 0) return;

  if (lastCountryByTab.get(tabId) === country) return;
  lastCountryByTab.set(tabId, country);

  chrome.tabs.sendMessage(tabId, { type: 'COUNTRY_DETECTED', country }, () => {
    if (chrome.runtime.lastError) {
      // If content script isn't ready, retry once
      setTimeout(() => {
        chrome.tabs.sendMessage(tabId, { type: 'COUNTRY_DETECTED', country }, () => void chrome.runtime.lastError);
      }, 250);
    }
  });
}

// Guard: make sure API exists (usually missing permission or bad registration)
if (!chrome.webRequest || !chrome.webRequest.onBeforeRequest) {
  console.error('[CMS Extension] chrome.webRequest unavailable. ' +
    'Check: manifest permissions ("webRequest"), host_permissions, and service worker registration.');
} else {
  chrome.webRequest.onBeforeRequest.addListener(
    (details) => {
      try {
        const url = new URL(details.url);
        const country =
          url.searchParams.get('country') ||
          url.searchParams.get('Country') ||
          url.searchParams.get('COUNTRY');

        if (!country) return;

        if (typeof details.tabId === 'number' && details.tabId >= 0) {
          console.log('[CMS Extension] Country detected:', country, 'tabId:', details.tabId);
          sendCountryToTab(details.tabId, country);
        } else {
          // Fallback: broadcast to known CMS tabs if tabId === -1 (e.g., service worker/fetch)
          chrome.tabs.query(
            { url: ['https://ctuscms.melaleuca.net/*', 'https://ct-apse-cms.sg.melaleuca.net/*'] },
            (tabs) => tabs.forEach((t) => sendCountryToTab(t.id, country))
          );
        }
      } catch (e) {
        console.warn('[CMS Extension] Failed to parse request URL:', details.url, e);
      }
    },
    API_FILTERS,
    [] // MV3 non-blocking
  );

  chrome.tabs.onRemoved.addListener((tabId) => lastCountryByTab.delete(tabId));
}

// Optional: log service worker lifecycle
self.addEventListener('activate', () => console.log('[CMS Extension] SW activated'));
self.addEventListener('install', () => console.log('[CMS Extension] SW installed'));
