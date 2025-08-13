// cms-enhancements.js
(() => {
  /* ──────────────────────────────────────────────────────────────────────────
   * BOOT
   * ────────────────────────────────────────────────────────────────────────── */
  console.log('[CMS Extension] cms-enhancements loaded (RPP + Family Stamps)');

  /* ──────────────────────────────────────────────────────────────────────────
   * CONFIG / CONSTANTS
   * ────────────────────────────────────────────────────────────────────────── */



  const TAB_LABELS   = ['Sort Order Family'];      // add localized variants if needed
  const ALL_LABELS   = ['all'];                    // add locales: ['tout','alle','todos','todas',...]

const CSV_KEY  = '__cmsStampsCSV';
const META_KEY = '__cmsStampsMeta';

// Invalidate cache when popup uploads/clears
chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === 'STAMP_CSV_UPDATED') {
    csvIndexByCountryFamily = null;
    csvLoadPromise = null;
    scheduleStampInject(60); // re-run injection soon
  }
});

async function getUploadedCSV() {
  try {
    const res = await chrome.storage.local.get(CSV_KEY);
    return res[CSV_KEY] || null;
  } catch {
    return null;
  }
}


const COUNTRY_MAP = {
  'United States': '1',
  'Canada': '2',
  'Mexico': '26',
  'United Kingdom': '11',   // en-GB
  'Ireland': '15',          // en-IE
  'Netherlands': '17',      // nl-NL
  'Germany': '25',          // de-DE
  'Poland': '30',           // pl-PL
  'Lithuania': '32'         // lt-LT
};

// North America
const STAMPS_NA = {
  9:  "SPECIAL OFFER",
  10: "COUPON",
  11: "THIS MONTH ONLY",
  12: "CLEARANCE",
  13: "SAVE 20%",
  14: "NEW",
  15: "LIMITED TIME",
  16: "HOLIDAY",
  17: "LOW IN STOCK",
  18: "SAVINGS PACK",
  19: "BEST SELLER",
  26: "Stamp 26",
  28: "Last Chance",
  29: "WHILE SUPPLIES LAST",
  30: "Travel Size",
  32: "Seasons of Pure",
  33: "Summer Sale",
  45: "WHILE SUPPLIES LAST",
  46: "Black Friday",
  47: "Flash Sale!"
};

// Europe
const STAMPS_EU = {
  1:  "LIMITED TIME",
  2:  "SAVINGS PACK",
  3:  "NEW",
  4:  "WHILE SUPPLIES LAST",
  6:  "SPECIAL OFFER",
  7:  "Black Week",
  9:  "VIP",
  10: "LIMITED SHELF LIFE"
};

// Map countries → which dictionary to use
// (You can list each country, or group by region if you add more later.)
const STAMP_MAPS_BY_COUNTRY = {
  // NA
  '1': STAMPS_NA,  // US
  '2': STAMPS_NA,  // CA
  '26': STAMPS_NA, // MX

  // EU
  '11': STAMPS_EU, // UK
  '15': STAMPS_EU, // IE
  '17': STAMPS_EU, // NL
  '25': STAMPS_EU, // DE
  '30': STAMPS_EU, // PL
  '32': STAMPS_EU  // LT
};

// Helper: get the right map for a given CountryID; fallback to NA if unknown
function getStampMapForCountry(countryId) {
  const id = (countryId == null) ? null : String(countryId).trim();
  return (id && STAMP_MAPS_BY_COUNTRY[id]) || STAMPS_NA;
}

const STAMP_STYLE_MAP = {
  'NEW':        { bg: '#006400', text: '#ffffff' }, // dark green
  'LIMITED TIME': { bg: '#f4af00', text: '#000' }, // gold and black
  'LIMITED SHELF LIFE' : { bg: '#FF0000', text: '#ffffff' } // red
  // fallback will be handled separately
};

// Support "A | B" and "A,B"
const STAMP_SEP = /\s*\|\s*|,\s*/g;


// Map a single token using the correct country map
function mapStampTokenForCountry(token, countryId) {
  const t = (token || '').trim();
  if (!t) return '';
  if (/^\d+$/.test(t)) {
    const map = getStampMapForCountry(countryId);
    return map[t] || t; // fallback to showing the numeric ID if unknown
  }
  // If token is already a name (not numeric), pass through
  return t;
}

// Convert a raw CSV stamp field to a display string, using the country
function toStampDisplayForCountry(stampRaw, countryId) {
  if (!stampRaw) return '';
  const parts = String(stampRaw)
    .split(STAMP_SEP)
    .map(tok => mapStampTokenForCountry(tok, countryId))
    .filter(Boolean);

  // de-dup while preserving order
  const seen = new Set();
  const dedup = parts.filter(p => (seen.has(p) ? false : (seen.add(p), true)));
  return dedup.join(' | ');
}


  const SELECTORS = {
    // rows-per-page (RPP)
    footers: ['.v-data-footer__select', '.v-data-footer .v-select'],
    // table for Family Stamps
    table: 'table',
    headerRow: 'thead tr',
    bodyRows: 'tbody tr',
  };

  const COL_LABELS = {
    familyId:    ['Product Family ID', 'Family ID', 'FamilyId', 'ProductFamilyID', 'ID', 'Id'],
    description: ['Description', 'Family Description'],
  };

  /* ──────────────────────────────────────────────────────────────────────────
   * DEBUG / GLOBAL STATE (must exist before any watcher uses it)
   * ────────────────────────────────────────────────────────────────────────── */
  const DEBUG = false; // toggle to true to see verbose logs
  const dbg = (...args) => { if (DEBUG) console.log('[CMS Extension][Stamps]', ...args); };

  // Family-Stamps state
  let detectedCountryID = null;                     // resolved country ID (e.g., "1")
  let csvIndexByCountryFamily = null;               // Map("countryId:familyId" -> "Stamp Names")
  let csvLoadPromise = null;                        // shared load promise to avoid duplicate fetches
  let appliedTables = new WeakSet();                // which tables have been injected at least once
  let lastCountryApplied = null;                    // last country we rendered for (logging only)
  let injectScheduled = false;                      // debounce gate for injectOrUpdateAllTables
  const tableState = new WeakMap();                 // per-table coalescing (headerSig,rowCount,countryId)

  /* Optional: quick helpers you can call from the *content-script* console */
  window.__cms_dump_state = () => {
    console.log('[CMS DBG] detectedCountryID =', detectedCountryID, 'type:', typeof detectedCountryID);
    return detectedCountryID;
  };
  window.__cms_force_country = (idOrName) => {
    const isId = /^\d+$/.test(String(idOrName));
    const id   = isId ? String(idOrName) : (COUNTRY_MAP[idOrName] || null);
    console.log('[CMS DBG] __cms_force_country called with', idOrName, '→', id);
    if (id) {
      detectedCountryID = id;
      console.log('[CMS DBG] detectedCountryID set to', detectedCountryID);
      scheduleStampInject(50);
      setTimeout(trySetAllOnce, 60);
    } else {
      console.warn('[CMS DBG] Could not resolve country from', idOrName);
    }
    return detectedCountryID;
  };

  /* ──────────────────────────────────────────────────────────────────────────
   * UTILS
   * ────────────────────────────────────────────────────────────────────────── */
  const norm     = (t)  => (t || '').trim().toLowerCase();
  const normText = (el) => norm(el?.textContent || '');
  const text     = (el) => (el?.textContent || el?.innerText || '').trim();

  function isVisible(el) {
    if (!el) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  // Normalize ids so CSV and table match
  function normalizeId(val) {
    if (val == null) return '';
    const s = String(val).trim();
    // keep numeric digits only (change to `return s;` if IDs can be alphanumeric)
    const digits = s.match(/\d+/g);
    return digits ? digits.join('') : s;
  }
  const normalizeCountryId = (val) => normalizeId(val);

  function activeTargetTab() {
    const tabs = Array.from(document.querySelectorAll('.v-tab, [role="tab"]'));
    const active = tabs.find(t =>
      t.getAttribute('aria-selected') === 'true' ||
      t.classList.contains('v-tab--active') ||
      t.classList.contains('v-item--active')
    );
    if (!active) return null;
    const label = normText(active);
    return TAB_LABELS.some(l => label === norm(l)) ? active : null;
  }

  // Header helpers/coalescing
  function headerSignature(headerRow) {
    return Array.from(headerRow.children).map(th => (th.textContent || '').trim()).join('|');
  }
  function getRowCount(tableEl) {
    return tableEl.querySelectorAll('tbody tr').length;
  }

  /* ──────────────────────────────────────────────────────────────────────────
   * COUNTRY SELECTOR (robust Vuetify scanner + watcher)
   * ────────────────────────────────────────────────────────────────────────── */
  const COUNTRY_NAME_SET = new Set(Object.keys(COUNTRY_MAP).map(n => n.toLowerCase()));
  const isCountryName = (str) => !!str && COUNTRY_NAME_SET.has(String(str).trim().toLowerCase());

  function scanCountryCandidates() {
    const nodes = Array.from(document.querySelectorAll('.v-select__slot'));
    const out = [];

    for (const slot of nodes) {
      const root =
        slot.closest('.v-input, .v-select, .v-text-field') ||
        slot.closest('.v-text-field') || slot;

      const labelEl   = slot.querySelector('label, .v-label');
      const labelText = text(labelEl);
      const labelIsCountry = labelText.toLowerCase() === 'country';

      const selectionEl   = slot.querySelector('.v-select__selections .v-select__selection');
      const selectionText = text(selectionEl);
      const hasSelectionText   = !!selectionText;
      const selectionIsCountry = isCountryName(selectionText);

      const hiddenInput = slot.querySelector('input[type="hidden"]');
      const hiddenVal   = (hiddenInput?.value || '').trim();
      const hasHiddenVal     = !!hiddenVal;
      const hiddenIsCountry  = isCountryName(hiddenVal) || /^\d+$/.test(hiddenVal);

      const visible = isVisible(root);

      // keep plausible candidates only
      if (labelIsCountry || selectionIsCountry || hiddenIsCountry) {
        out.push({
          root, slot, labelEl, labelText, labelIsCountry,
          selectionEl, selectionText, hasSelectionText, selectionIsCountry,
          hiddenInput, hiddenVal, hasHiddenVal, hiddenIsCountry,
          visible
        });
      }
    }
    return out;
  }

  function pickBestCandidate(cands) {
    for (const c of cands) {
      let score = 0;
      if (c.visible)             score += 3;
      if (c.hasSelectionText)    score += 2;
      if (c.hasHiddenVal)        score += 2;
      if (c.labelIsCountry)      score += 2;
      if (c.selectionIsCountry)  score += 3;
      if (c.hiddenIsCountry)     score += 3;
      c._score = score;
    }
    cands.sort((a, b) => b._score - a._score);
    return cands[0] || null;
  }

  function readCountryFromCandidate(c) {
    const nameOrId = (c.selectionText || c.hiddenVal || '').trim();
    if (!nameOrId) return { name: null, id: null };
    if (/^\d+$/.test(nameOrId)) return { name: null, id: nameOrId };       // numeric id
    const lower = nameOrId.toLowerCase();
    const canonical = Object.keys(COUNTRY_MAP).find(k => k.toLowerCase() === lower);
    if (canonical) return { name: canonical, id: COUNTRY_MAP[canonical] }; // name mapped
    if (COUNTRY_MAP[nameOrId]) return { name: nameOrId, id: COUNTRY_MAP[nameOrId] };
    return { name: nameOrId, id: null };
  }

  async function setDetectedCountryIdFromNameOrId({ name, id }, source = 'selector') {
    const newId = id ? String(id).trim() : (name && COUNTRY_MAP[name]) ? COUNTRY_MAP[name] : null;
    if (!newId || detectedCountryID === newId) return;

    detectedCountryID = newId;
    try {
      const resolvedName = name || (Object.entries(COUNTRY_MAP).find(([, v]) => v === newId)?.[0] || null);
      const store = (chrome.storage && chrome.storage.session) ? chrome.storage.session : chrome.storage?.local;
      if (store) await store.set({ __cmsCountryId: newId, __cmsCountryName: resolvedName });
    } catch {}
    console.log(`[CMS Extension] Country (${source}):`, name || '(id)', '→', newId);

    scheduleStampInject(60);
    setTimeout(trySetAllOnce, 80); // helps push the table out of "No data available"
  }

  function attachCountryWatcherToCandidate(cand) {
    const root = cand.root;
    let last = null;

    const readAndUpdate = () => {
      const now = readCountryFromCandidate({
        ...cand,
        selectionText: text(root.querySelector('.v-select__selections .v-select__selection')),
        hiddenVal: (root.querySelector('input[type="hidden"]')?.value || '').trim()
      });
      const sig = `${now.name || ''}|${now.id || ''}`;
      if (sig !== last) {
        last = sig;
        setDetectedCountryIdFromNameOrId(now, 'selector-watch');
      }
    };

    readAndUpdate();
    const mo = new MutationObserver(() => readAndUpdate());
    mo.observe(root, { childList: true, subtree: true, characterData: true, attributes: true });
    document.addEventListener('click', readAndUpdate, true);

    return () => { try { mo.disconnect(); } catch {} document.removeEventListener('click', readAndUpdate, true); };
  }

  function initCountrySelectorWatcher() {
    let detach = null;

    const tryAttach = () => {
      const cands = scanCountryCandidates();
      if (!cands.length) return;
      const best = pickBestCandidate(cands);
      if (!best) return;

      const now = readCountryFromCandidate(best);
      setDetectedCountryIdFromNameOrId(now, 'selector-init');

      if (detach) detach();
      detach = attachCountryWatcherToCandidate(best);
    };

    tryAttach();

    // keep looking (SPA)
    new MutationObserver(() => tryAttach()).observe(document.body, { childList: true, subtree: true });
    window.addEventListener('locationchange', tryAttach);
  }

  /* ──────────────────────────────────────────────────────────────────────────
   * RPP = "All" (manual tab trigger, SPA aware)
   * ────────────────────────────────────────────────────────────────────────── */
  let appliedFooters = new WeakSet(); // per-footer gate

  function findVisibleFooter() {
    const all = SELECTORS.footers.flatMap(sel => Array.from(document.querySelectorAll(sel)));
    for (const el of all) {
      if (!isVisible(el)) continue;
      const sel = el.querySelector('.v-select__selection');
      const current = normText(sel);
      if (current && current !== 'all') return el; // needs update
    }
    return all.find(isVisible) || null;
  }

  function getCurrentRpp(scope) {
    const sel = scope?.querySelector('.v-select__selection');
    return normText(sel);
  }

  function findActivator(footer) {
    return footer.querySelector('.v-input__slot[role="button"][aria-haspopup="listbox"]') ||
           footer.querySelector('[role="button"][aria-haspopup="listbox"]') ||
           footer.querySelector('.v-select__slot') ||
           footer.querySelector('.v-input__append-inner') ||
           footer;
  }

  function openDropdown(footer) {
    const activator = findActivator(footer);
    activator?.click();
    return activator || null;
  }

  async function waitForListbox({ id, timeout = 2500 }) {
    const start = performance.now();
    return new Promise((resolve) => {
      (function check() {
        let el = id ? document.getElementById(id) : null;
        if (!el) el = document.querySelector('.v-menu__content [role="listbox"], .v-menu__content .v-select-list');
        if (el) return resolve(el);
        if (performance.now() - start > timeout) return resolve(null);
        requestAnimationFrame(check);
      })();
    });
  }

  function getActiveItem(listbox) {
    return listbox.querySelector('.v-list-item--active') || listbox.querySelector('[aria-selected="true"]') || null;
  }
  const getItemTitle = (el) => (el?.querySelector('.v-list-item__title')?.textContent || el?.textContent || '').trim();

  async function pressKey(el, key, delay = 90) {
    el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    el.dispatchEvent(new KeyboardEvent('keyup',   { key, bubbles: true }));
    await new Promise(r => setTimeout(r, delay));
  }
  function dispatchClickSequence(target) {
    const seq = [
      new PointerEvent('pointerdown', { bubbles: true }),
      new MouseEvent('mousedown',    { bubbles: true }),
      new MouseEvent('mouseup',      { bubbles: true }),
      new MouseEvent('click',        { bubbles: true }),
    ];
    seq.forEach(ev => target.dispatchEvent(ev));
  }

  async function selectAll(listbox) {
    if (!listbox) return false;
    listbox.focus({ preventScroll: false });
    await pressKey(listbox, 'Home');

    const isAllLabel = (txt) => ALL_LABELS.includes(norm(txt));

    for (let i = 0; i < 24; i++) {
      const active = getActiveItem(listbox);
      const label  = getItemTitle(active);
      if (isAllLabel(label)) {
        await pressKey(listbox, 'Enter');
        return true;
      }
      await pressKey(listbox, 'ArrowDown');
    }

    const allTitle = Array.from(listbox.querySelectorAll('.v-list-item__title'))
                      .find(n => isAllLabel(n.textContent || ''));
    const allItem = allTitle?.closest('.v-list-item') || allTitle;
    if (allItem) {
      allItem.scrollIntoView({ block: 'nearest' });
      dispatchClickSequence(allItem);
      await new Promise(r => setTimeout(r, 140));
      return true;
    }

    await pressKey(listbox, 'End');
    await pressKey(listbox, 'Enter');
    await new Promise(r => setTimeout(r, 120));
    return true;
  }

  async function trySetAllOnce() {
    if (!activeTargetTab()) return; // only act on the Sort Order Family tab

    const footer = findVisibleFooter();
    if (!footer) return;

    if (appliedFooters.has(footer)) return; // already applied here

    const current = getCurrentRpp(footer);
    if (current === 'all') {
      appliedFooters.add(footer);
      console.log('[CMS Extension] Rows per page already All.');
      return;
    }

    const activator = openDropdown(footer);
    if (!activator) return console.warn('[CMS Extension] Could not open rows-per-page dropdown.');

    const listId  = activator.getAttribute?.('aria-owns') || null;
    await new Promise(r => setTimeout(r, 120));
    const listbox = await waitForListbox({ id: listId, timeout: 2500 });
    if (!listbox) return console.warn('[CMS Extension] Listbox did not appear.');

    await selectAll(listbox);

    setTimeout(() => {
      const after    = getCurrentRpp(footer);
      const pageText = document.querySelector('.v-data-footer__pagination')?.textContent?.trim();
      if (after === 'all' || (pageText && /1-\d+\s+of\s+\d+$/i.test(pageText))) {
        appliedFooters.add(footer);
        console.log('[CMS Extension] Rows per page set to All.');
      } else {
        console.warn('[CMS Extension] Rows per page not updated. Current:', after || '(blank)', 'Pagination:', pageText || '(n/a)');
      }
    }, 350);
  }

  // RPP triggers: user clicks / tab becomes active / DOM churn
  document.addEventListener('click', () => setTimeout(trySetAllOnce, 120), true);
  const tabRoot = document.querySelector('.v-tabs, [role="tablist"]') || document.body;
  new MutationObserver((muts) => {
    for (const m of muts) {
      if (m.type === 'attributes' && m.attributeName === 'aria-selected') {
        if (m.target.getAttribute('role') === 'tab' && m.target.getAttribute('aria-selected') === 'true') {
          setTimeout(trySetAllOnce, 120);
        }
      }
    }
  }).observe(tabRoot, { attributes: true, subtree: true, attributeFilter: ['aria-selected'] });
  new MutationObserver(() => setTimeout(trySetAllOnce, 100))
    .observe(document.body, { childList: true, subtree: true });

  (function hookHistoryNavigationRPP() {
    const reset = () => { appliedFooters = new WeakSet(); setTimeout(trySetAllOnce, 200); };
    const _push = history.pushState, _repl = history.replaceState;
    history.pushState = function () { const r = _push.apply(this, arguments); window.dispatchEvent(new Event('locationchange')); return r; };
    history.replaceState = function () { const r = _repl.apply(this, arguments); window.dispatchEvent(new Event('locationchange')); return r; };
    window.addEventListener('popstate',  () => window.dispatchEvent(new Event('locationchange')));
    window.addEventListener('hashchange',() => window.dispatchEvent(new Event('locationchange')));
    window.addEventListener('locationchange', reset);
  })();

  /* ──────────────────────────────────────────────────────────────────────────
   * CSV LOADING / PARSING
   * ────────────────────────────────────────────────────────────────────────── */
  async function loadCSVIndexed() {
  if (csvIndexByCountryFamily) return csvIndexByCountryFamily;
  if (!csvLoadPromise) {
    csvLoadPromise = (async () => {
      try {
        // 1) Prefer uploaded CSV from storage
        let text = await getUploadedCSV();

        // 2) Fallback to bundled CSV file
        if (!text) {
          const url = chrome.runtime.getURL('data/family-stamps.csv');
          const res = await fetch(url);
          text = await res.text();
        }

        // Strip BOM if present
        if (text && text.charCodeAt(0) === 0xFEFF) text = text.slice(1);

        const rows = parseCSV(text);
        const map = new Map();

        for (const r of rows) {
          const countryIdRaw = (r.CountryID || r.CountryId || r.countryId || '').trim();
          const famIdRaw     = (r.ProductFamilyID || r.FamilyId || r.familyId || '').trim();
          let stamp          = (r.FamilyStampNames || r.StampNames || r.StampName || r.StampID || '').trim();

          const countryId = normalizeCountryId(countryIdRaw);
          const famId     = normalizeId(famIdRaw);
          if (!countryId || !famId) continue;

          const key = `${countryId}:${famId}`;
          if (map.has(key)) {
            const prev = map.get(key);
            if (stamp && !prev.split(' | ').includes(stamp)) {
              map.set(key, `${prev} | ${stamp}`);
            }
          } else {
            map.set(key, stamp);
          }
        }

        csvIndexByCountryFamily = map;
        return map;
      } catch (e) {
        console.warn('[CMS Extension] Failed to load family-stamps CSV:', e);
        return new Map();
      }
    })();
  }
  return csvLoadPromise;
}

  function parseCSV(str) {
    // Strip UTF-8 BOM if present
    if (str.charCodeAt(0) === 0xFEFF) str = str.slice(1);

    const out = [];
    let i = 0, field = '', row = [], inQuotes = false;
    const pushField = () => { row.push(field); field = ''; };
    const pushRow   = () => { if (row.length) out.push(row); row = []; };

    while (i < str.length) {
      const c = str[i++];
      if (inQuotes) {
        if (c === '"') {
          if (str[i] === '"') { field += '"'; i++; } else { inQuotes = false; }
        } else field += c;
      } else {
        if (c === '"') inQuotes = true;
        else if (c === ',') pushField();
        else if (c === '\r') { /* ignore */ }
        else if (c === '\n') { pushField(); pushRow(); }
        else field += c;
      }
    }
    if (field.length || row.length) { pushField(); pushRow(); }
    if (!out.length) return [];
    const headers = out[0].map(h => h.trim());
    return out.slice(1).map(r => {
      const obj = {};
      headers.forEach((h, idx) => obj[h] = (r[idx] || '').trim());
      return obj;
    });
  }

  /* ──────────────────────────────────────────────────────────────────────────
   * TABLE DISCOVERY + HEADER/INDEX HELPERS
   * ────────────────────────────────────────────────────────────────────────── */
  function findColumnIndexByLabels(headerCells, labels) {
    const lc = labels.map(s => s.toLowerCase());
    for (let i = 0; i < headerCells.length; i++) {
      const text = (headerCells[i].textContent || '').trim().toLowerCase();
      if (lc.some(lbl => text === lbl || text.includes(lbl))) return i;
    }
    return -1;
  }

  function getFamilyIdIndex(headerCells) {
    let idx = findColumnIndexByLabels(headerCells, COL_LABELS.familyId);
    if (idx !== -1) return idx;

    idx = headerCells.findIndex(th => (th.textContent || '').trim().toLowerCase() === 'id');
    if (idx !== -1) return idx;

    // fallback for the shape: ['', 'Status', 'ID', 'Image', 'Description', 'Sort Order', ...]
    const headerTexts   = headerCells.map(th => (th.textContent || '').trim());
    const hasDesc       = headerTexts.some(t => t.toLowerCase() === 'description');
    const hasSortOrder  = headerTexts.some(t => t.toLowerCase() === 'sort order');
    const hasStatus     = headerTexts.some(t => t.toLowerCase() === 'status');
    const hasImage      = headerTexts.some(t => t.toLowerCase() === 'image');

    if (hasDesc && hasSortOrder && (hasStatus || hasImage)) {
      const idIdx = headerTexts.findIndex(t => t.toLowerCase() === 'id');
      if (idIdx !== -1) return idIdx;
      if (headerCells.length > 2) {
        console.warn('[CMS Extension][Stamps] Falling back to column index 2 for Family ID.');
        return 2;
      }
    }
    return -1;
  }

  function getDescIndex(headerCells) {
    let idx = findColumnIndexByLabels(headerCells, COL_LABELS.description);
    if (idx !== -1) return idx;

    // heuristic for your dump: description at index 4
    const texts = headerCells.map(th => (th.textContent || '').trim().toLowerCase());
    const hasId        = texts.includes('id');
    const hasSortOrder = texts.includes('sort order');
    const hasStatus    = texts.includes('status') || texts.includes('image');
    if (hasId && hasSortOrder && headerCells.length > 4) return 4;

    return -1;
  }

  function findSortOrderTables() {
    const tables  = Array.from(document.querySelectorAll(SELECTORS.table)).filter(isVisible);
    const matches = [];
    for (const table of tables) {
      const headerRow = table.querySelector(SELECTORS.headerRow);
      if (!headerRow) continue;
      const headerCells   = Array.from(headerRow.children);
      const headerTexts   = headerCells.map(th => (th.textContent || '').trim());
      const familyIdIndex = getFamilyIdIndex(headerCells);
      const descIndex     = getDescIndex(headerCells);
      dbg('Inspect headers:', headerTexts, '=> familyIdIdx:', familyIdIndex, 'descIdx:', descIndex);
      if (familyIdIndex !== -1 && descIndex !== -1) {
        matches.push({ table, headerRow, headerCells, familyIdIndex, descIndex });
      }
    }
    if (!matches.length) dbg('No matching table (needs FamilyID & Description columns)');

    // Prefer table that clearly has both 'sort order' and 'description'
    const preferred = matches.filter(({ headerCells }) => {
      const texts = headerCells.map(th => (th.textContent || '').trim().toLowerCase());
      return texts.includes('sort order') && (texts.includes('description') || texts[4] === 'description');
    });
    return preferred.length ? preferred : matches;
  }

  function ensureStampHeader(headerRow, insertAfterIndex) {
    const existing = Array.from(headerRow.children).find(th => th.dataset?.stampCol === '1');
    if (existing) return existing;
    const th = document.createElement('th');
    th.className = 'text-center';
    th.dataset.stampCol = '1';
    th.innerHTML = '<span>Family Stamp</span>';
    const target = headerRow.children[insertAfterIndex + 1] || null;
    headerRow.insertBefore(th, target);
    dbg('Inserted "Family Stamp" header after index', insertAfterIndex);
    return th;
  }

function upsertStampCells(tbodyRows, familyIdIndex, insertAfterIndex, countryId, indexMap) {
  const targetPos = insertAfterIndex + 1;

  for (const row of tbodyRows) {
    const cells = row.querySelectorAll('td');
    if (!cells.length) continue;

    // Ensure we have a dedicated cell right after Description
    let stampCell = Array.from(cells).find(td => td.dataset?.stampCell === '1');
    if (!stampCell) {
      stampCell = document.createElement('td');
      stampCell.className = 'text-center';
      stampCell.dataset.stampCell = '1';
      if (targetPos >= cells.length) row.appendChild(stampCell);
      else row.insertBefore(stampCell, cells[targetPos]);
    }

    // Compute raw stamp value (from CSV index)
    let stampText = '';
    if (countryId && indexMap) {
      const rawFamilyId = (cells[familyIdIndex]?.textContent || '').trim();
      const familyId    = normalizeId(rawFamilyId);
      const key         = `${normalizeCountryId(countryId)}:${familyId}`;
      stampText         = indexMap.get(key) || '';
    }

    // Map IDs → display labels using the active country
    const display = toStampDisplayForCountry(stampText, countryId).trim();

    // Style map: expect keys by label (normalize to upper)
    const styleKey = display.toUpperCase();
    const style = (typeof STAMP_STYLE_MAP !== 'undefined' && STAMP_STYLE_MAP[styleKey])
      ? STAMP_STYLE_MAP[styleKey]
      : { bg: '#ffffff', text: '#000000', border: '#ccc' };

    // Render pill (compact, pill-shaped). Clear if no display.
    if (display) {
      stampCell.innerHTML =
        `<span class="cms-stamp-pill"
           style="
             display:inline-block;
             padding:2px 8px;
             font-size:0.70rem;
             line-height:1.1;
             border-radius:9999px;
             background:${style.bg};
             color:${style.text};
             border:1px solid ${style.border || style.bg};
             white-space:nowrap;
           ">
           ${display}
         </span>`;
      stampCell.title = display;
    } else {
      stampCell.innerHTML = '';
      stampCell.title = '';
    }

    // Optional: keep raw for debugging
    stampCell.dataset.stampRaw = stampText;
  }
}


  /* ──────────────────────────────────────────────────────────────────────────
   * INJECTION ORCHESTRATOR
   * ────────────────────────────────────────────────────────────────────────── */
  async function injectStampColumnIntoTable(tableInfo) {
    const { table, headerRow } = tableInfo;
    if (!table || !isVisible(table)) return;

    const headerCells   = Array.from(headerRow.children);
    const familyIdIndex = getFamilyIdIndex(headerCells);
    const descIndex     = getDescIndex(headerCells);
    if (familyIdIndex === -1 || descIndex === -1) return;

    // Coalesce: skip if nothing meaningful changed for this table
    const prev = tableState.get(table);
    const curr = {
      headerSig: headerSignature(headerRow),
      rowCount:  getRowCount(table),
      countryId: detectedCountryID || ''
    };
    if (prev &&
        prev.headerSig === curr.headerSig &&
        prev.rowCount  === curr.rowCount  &&
        prev.countryId === curr.countryId) {
      return; // no-op
    }
    tableState.set(table, curr);

    ensureStampHeader(headerRow, descIndex);

    const rows = table.querySelectorAll(SELECTORS.bodyRows);
    if (!rows.length) { dbg('No tbody rows yet; will retry on next mutation'); return; }

    let indexMap = null;
    if (detectedCountryID) indexMap = await loadCSVIndexed();

    upsertStampCells(rows, familyIdIndex, descIndex, detectedCountryID, indexMap);
    appliedTables.add(table);
  }

  async function injectOrUpdateAllTables() {
    if (!activeTargetTab()) return;

    const tables = findSortOrderTables();
    if (!tables.length) return;

    if (detectedCountryID) await loadCSVIndexed();

    for (const info of tables) {
      await injectStampColumnIntoTable(info);
    }

    if (detectedCountryID && lastCountryApplied !== detectedCountryID) {
      lastCountryApplied = detectedCountryID;
      console.log('[CMS Extension] Family Stamp column applied/updated for country', detectedCountryID);
    }
  }

  // Debounce/coalesce injections across noisy DOM mutations
  function scheduleStampInject(delay = 200) {
    if (injectScheduled) return;
    injectScheduled = true;
    setTimeout(async () => {
      try { await injectOrUpdateAllTables(); }
      catch (e) { console.warn('[CMS Extension] Inject error:', e); }
      finally { injectScheduled = false; }
    }, delay);
  }

  // SPA navigation hooks for stamp updates
  (function hookHistoryNavigationStamps() {
    const reset = () => { appliedTables = new WeakSet(); scheduleStampInject(200); };
    const _push = history.pushState, _repl = history.replaceState;
    history.pushState   = function () { const r = _push.apply(this, arguments); window.dispatchEvent(new Event('locationchange')); return r; };
    history.replaceState= function () { const r = _repl.apply(this, arguments); window.dispatchEvent(new Event('locationchange')); return r; };
    window.addEventListener('popstate',   () => window.dispatchEvent(new Event('locationchange')));
    window.addEventListener('hashchange', () => window.dispatchEvent(new Event('locationchange')));
    window.addEventListener('locationchange', reset);
  })();

  // DOM observer for stamps (broad—but coalesced by scheduleStampInject)
  new MutationObserver(() => scheduleStampInject(120))
    .observe(document.body, { childList: true, subtree: true });

  /* ──────────────────────────────────────────────────────────────────────────
   * BACKGROUND -> CONTENT MESSAGE (optional bonus signal)
   * ────────────────────────────────────────────────────────────────────────── */
  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === 'COUNTRY_DETECTED') {
      const id = COUNTRY_MAP[message.country] || null;
      if (id && id !== detectedCountryID) {
        detectedCountryID = id;
        console.log('[CMS Extension] Country set from background:', message.country, `(ID: ${id})`);
        scheduleStampInject(80);
      }
    }
  });

  /* ──────────────────────────────────────────────────────────────────────────
   * DIAGNOSTICS (trigger from page console via CustomEvent)
   * ────────────────────────────────────────────────────────────────────────── */
  (function bridgeCountryDiag() {
    document.addEventListener('CMS_COUNTRY_DIAG', () => {
      const cands = scanCountryCandidates();
      console.log('[Country-DIAG] candidates found:', cands.length);
      for (const c of cands) {
        console.log('[Country-DIAG] cand:', {
          labelText: c.labelText,
          selectionText: c.selectionText,
          hiddenVal: c.hiddenVal,
          visible: c.visible,
          labelIsCountry: c.labelIsCountry,
          selectionIsCountry: c.selectionIsCountry,
          hiddenIsCountry: c.hiddenIsCountry
        });
      }
      const best = pickBestCandidate(cands);
      if (best) {
        const now = readCountryFromCandidate(best);
        console.log('[Country-DIAG] best:', {
          labelText: best.labelText,
          selectionText: best.selectionText,
          hiddenVal: best.hiddenVal,
          _score: best._score
        });
        console.log('[Country-DIAG] resolved:', now);
        // actively set once so state is guaranteed
        setDetectedCountryIdFromNameOrId(now, 'diag');
      } else {
        console.log('[Country-DIAG] no plausible candidate');
      }
      console.log('[Country-DIAG] detectedCountryID current:', detectedCountryID);
    });
    console.log('[CMS Extension] Country diag ready: document.dispatchEvent(new CustomEvent("CMS_COUNTRY_DIAG"))');
  })();

  (function bridgeStampsDiag() {
    async function runStampsDiag() {
      const tables = findSortOrderTables();
      const tableInfo = tables[0];
      const log = [];
      const push = (...a) => { console.log('[Stamps-DIAG]', ...a); log.push(a.join(' ')); };

      if (!tableInfo) { push('No matching table'); return log.join('\n'); }
      const { table, headerRow } = tableInfo;
      const headerCells   = Array.from(headerRow.children);
      const familyIdIndex = getFamilyIdIndex(headerCells);
      const descIndex     = getDescIndex(headerCells);
      push('familyIdIndex:', familyIdIndex, 'descIndex:', descIndex);

      const rows = Array.from(table.querySelectorAll('tbody tr')).slice(0, 10);
      if (!rows.length) { push('No body rows'); return log.join('\n'); }

      const map = await loadCSVIndexed();
      push('detectedCountryID:', detectedCountryID, 'normCountry:', normalizeCountryId(detectedCountryID), 'map size:', map.size);

      for (const row of rows) {
        const cells = row.querySelectorAll('td');
        const rawId = (cells[familyIdIndex]?.textContent || '').trim();
        const famId = normalizeId(rawId);
        const key   = `${normalizeCountryId(detectedCountryID)}:${famId}`;
        const hit   = map.get(key);
        push('row famId raw=', JSON.stringify(rawId), 'norm=', famId, 'key=', key, '=>', hit || '(no match)');
      }
      return log.join('\n');
    }

    document.addEventListener('CMS_STAMPS_DIAG', async () => {
      const out = await runStampsDiag();
      console.log('[Stamps-DIAG dump]\n' + out);
    });
    console.log('[CMS Extension] Stamps diag ready: document.dispatchEvent(new CustomEvent("CMS_STAMPS_DIAG"))');
  })();

  /* ──────────────────────────────────────────────────────────────────────────
   * STARTUP
   * ────────────────────────────────────────────────────────────────────────── */
  initCountrySelectorWatcher();   // begin country detection from the visible selector
  setTimeout(trySetAllOnce, 300); // RPP: user can click the tab, we’ll finish the rest
  scheduleStampInject(350);       // Stamps: header now; cells fill as country/CSV become ready
})();
