const imgEl = document.getElementById("toggleImageLoader");
const darkEl = document.getElementById("darkModeActive");
const recentsEl = document.getElementById("displayRecentSearches");
const changeEl = document.getElementById("changeIndicator");

// Guard in case elements aren’t present
imgEl && imgEl.addEventListener("click", toggleImageLoader);
darkEl && darkEl.addEventListener("click", toggleDarkMode);
recentsEl && recentsEl.addEventListener("click", toggleRecentSearches);
changeEl && changeEl.addEventListener("click", toggleChangeIndicator);

function initialLoad() {
  chrome.storage.local.get("settings", (result) => {
    if (result["settings"]) {
      if (result["settings"]["imageLoaderActive"] == "active") {
        imgEl && (imgEl.checked = true);
      }
      if (result["settings"]["darkModeActive"] == "active") {
        darkEl && (darkEl.checked = true);
      }
      if (result["settings"]["displayRecentSearches"] == "active") {
        recentsEl && (recentsEl.checked = true);
      }
      if (result["settings"]["changeIndicator"] == "active") {
        changeEl && (changeEl.checked = true);
      }
    } else {
      chrome.storage.local.set({ "settings": { "imageLoaderActive": "inactive" } });
    }
  });
}

function toggleImageLoader() {
  chrome.storage.local.get("settings", (result) => {
    const s = result["settings"] || {};
    s["imageLoaderActive"] = s["imageLoaderActive"] == "active" ? "inactive" : "active";
    chrome.storage.local.set({ settings: s });
  });
}

function toggleDarkMode() {
  chrome.storage.local.get("settings", (result) => {
    const s = result["settings"] || {};
    s["darkModeActive"] = s["darkModeActive"] == "active" ? "inactive" : "active";
    chrome.storage.local.set({ settings: s });
  });
}

function toggleRecentSearches() {
  chrome.storage.local.get("settings", (result) => {
    const s = result["settings"] || {};
    s["displayRecentSearches"] = s["displayRecentSearches"] == "active" ? "inactive" : "active";
    chrome.storage.local.set({ settings: s });
  });
}

function toggleChangeIndicator() {
  chrome.storage.local.get("settings", (result) => {
    const s = result["settings"] || {};
    s["changeIndicator"] = s["changeIndicator"] == "active" ? "inactive" : "active";
    chrome.storage.local.set({ settings: s });
  });
}

initialLoad();


// =========================
// NEW: Family Stamps CSV upload
// =========================
(() => {
  // Only run if the upload UI exists in popup.html
  const fileEl   = document.querySelector('#cmsStampsFile');
  const uploadEl = document.querySelector('#cmsUploadBtn');
  const clearEl  = document.querySelector('#cmsClearBtn');
  const statusEl = document.querySelector('#cmsStampsStatus');
  const srcEl    = document.querySelector('#cmsStampsSource');
  const updEl    = document.querySelector('#cmsStampsUpdated');
  const rowsEl   = document.querySelector('#cmsStampsRows');

  if (!uploadEl || !clearEl) return; // popup doesn’t include the upload panel yet

  const CSV_KEY  = '__cmsStampsCSV';
  const META_KEY = '__cmsStampsMeta';

  const setStatus = (msg, color = '#666') => {
    statusEl.textContent = msg;
    statusEl.style.color = color;
  };

  const parseRowCount = (csvText) => {
    const lines = (csvText || '').trim().split(/\r?\n/);
    return Math.max(0, lines.length - 1); // rough (skip header)
  };

  async function refreshMetaUI() {
    const { [META_KEY]: meta } = await chrome.storage.local.get(META_KEY);
    if (meta) {
      srcEl.textContent  = meta.source || 'uploaded';
      updEl.textContent  = meta.updated ? new Date(meta.updated).toLocaleString() : '–';
      rowsEl.textContent = String(meta.rows ?? '–');
    } else {
      srcEl.textContent  = 'bundled';
      updEl.textContent  = '–';
      rowsEl.textContent = '–';
    }
  }

  async function notifyContentScripts() {
    try { await chrome.runtime.sendMessage({ type: 'STAMP_CSV_UPDATED' }); } catch {}
  }

  async function saveCSV(raw) {
    const meta = {
      updated: Date.now(),
      rows: parseRowCount(raw),
      source: 'uploaded'
    };
    await chrome.storage.local.set({ [CSV_KEY]: raw, [META_KEY]: meta });
  }

  async function clearCSV() {
    await chrome.storage.local.remove([CSV_KEY, META_KEY]);
  }

  document.addEventListener('DOMContentLoaded', refreshMetaUI);

  uploadEl.addEventListener('click', async () => {
    const file = fileEl?.files?.[0];
    if (!file) { setStatus('Choose a CSV file first.', '#a60'); return; }

    try {
      setStatus('Reading file…');
      const text = await file.text();

      // Optional sanity check for expected headers
      const hasHeaders = /ProductFamilyID/i.test(text) && /StampID/i.test(text) && /CountryID/i.test(text);
      if (!hasHeaders) setStatus('CSV headers look unusual (expected ProductFamilyID, StampID, CountryID). Continuing…', '#a60');

      await saveCSV(text);
      await refreshMetaUI();
      await notifyContentScripts();

      setStatus('CSV saved. Pages will use the uploaded data.', '#0a0');
    } catch (e) {
      console.error(e);
      setStatus('Upload failed. See console for details.', '#a60');
    }
  });

  clearEl.addEventListener('click', async () => {
    await clearCSV();
    await refreshMetaUI();
    await notifyContentScripts();
    setStatus('Cleared uploaded CSV. Using bundled file.', '#0a0');
  });
})();
