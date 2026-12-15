// ============================================================
// KALU STORAGE v0.8.0 — SESSÃO HÍBRIDA, ÍCONES OFFLINE 0MS E
// INDEXEDDB ILIMITADO PARA APPS & WIDGETS
// ============================================================
const WORKSPACE_KEY = 'kalu_workspace_v2';
const APP_STATES_KEY = 'kalu_app_states_v1';
const SESSION_KEY = 'kalu_session_v1';
const ICON_B64_KEY = 'kalu_icons_b64_v1';

const DB_NAME = 'kalu_apps_db';
const DB_VERSION = 2;
const STORE_PACKAGES = 'installed_apps';
const STORE_APP_STATES = 'app_states';

const KaluStorage = (() => {
  let dbPromise = null;
  const bus = (() => {
    try {
      return typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('kalu_local_bus') : null;
    } catch {
      return null;
    }
  })();

  function generateUuidV4() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : ((r & 0x3) | 0x8);
      return v.toString(16);
    });
  }

  function emitCacheEvent(kind, payload = {}) {
    const detail = { kind, ts: Date.now(), ...payload };
    try { window.dispatchEvent(new CustomEvent('kalu:cache-changed', { detail })); } catch {}
    try { bus?.postMessage(detail); } catch {}
  }

  if (bus) {
    bus.onmessage = e => {
      if (!e?.data) return;
      try {
        window.dispatchEvent(new CustomEvent('kalu:cache-changed', { detail: { ...e.data, fromBus: true } }));
      } catch {}
    };
  }

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = e => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_PACKAGES)) {
          db.createObjectStore(STORE_PACKAGES, { keyPath: 'appId' });
        }
        if (!db.objectStoreNames.contains(STORE_APP_STATES)) {
          db.createObjectStore(STORE_APP_STATES, { keyPath: 'appId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  function generateSessionToken() {
    return generateUuidV4().replace(/-/g, '') + generateUuidV4().replace(/-/g, '');
  }

  // -------------------- SESSÃO HÍBRIDA COM TOKEN CRIPTOGRÁFICO (RLS SEGURO) --------------------
  function getOrCreateSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.userId === 'string' && parsed.userId.length >= 32) {
          let mutated = false;
          if (!parsed.sessionToken || parsed.sessionToken.length < 32) {
            parsed.sessionToken = generateSessionToken();
            mutated = true;
          }
          parsed.settings = {
            ...(parsed.settings || {}),
            haptic: parsed.settings?.haptic !== false,
            noise: parsed.settings?.noise !== false,
            themeMode: parsed.settings?.themeMode || 'dark',
            accentColor: parsed.settings?.accentColor || '#c9a66b',
            hideAppNames: !!parsed.settings?.hideAppNames,
            showWatermark: parsed.settings?.showWatermark !== false,
            bgPreset: parsed.settings?.bgPreset || 'obsidian',
            bgDim: typeof parsed.settings?.bgDim === 'number' ? parsed.settings.bgDim : 36,
            bgBlur: typeof parsed.settings?.bgBlur === 'number' ? parsed.settings.bgBlur : 0,
            birthdate: parsed.settings?.birthdate || '',
            gridPresets: (parsed.settings?.gridPresets && typeof parsed.settings.gridPresets === 'object')
              ? parsed.settings.gridPresets
              : { mobile: 'max', tablet: 'max', notebook: 'max', desktop: 'max' }
          };
          if (mutated) {
            try { localStorage.setItem(SESSION_KEY, JSON.stringify(parsed)); } catch {}
          }
          return parsed;
        }
      }
    } catch {}

    const fresh = {
      userId: generateUuidV4(),
      sessionToken: generateSessionToken(),
      email: '',
      codename: 'Operador',
      role: 'user',
      isAnonymous: true,
      settings: { haptic: true, noise: true },
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(fresh)); } catch {}
    return fresh;
  }

  function saveSession(nextSession, silent = false) {
    const cur = getOrCreateSession();
    const merged = {
      ...cur,
      ...nextSession,
      sessionToken: nextSession?.sessionToken || cur.sessionToken || generateSessionToken(),
      settings: {
        ...(cur.settings || {}),
        ...(nextSession?.settings || {}),
        haptic: (nextSession?.settings?.haptic ?? cur.settings?.haptic) !== false,
        noise: (nextSession?.settings?.noise ?? cur.settings?.noise) !== false
      },
      updatedAt: Date.now()
    };
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(merged)); } catch {}
    if (!silent) emitCacheEvent('session', { userId: merged.userId, isAnonymous: merged.isAnonymous });
    return merged;
  }

  function resetToNewAnonymousSession() {
    const cur = getOrCreateSession();
    const fresh = {
      userId: generateUuidV4(),
      sessionToken: generateSessionToken(),
      email: '',
      codename: 'Operador',
      role: 'user',
      isAnonymous: true,
      settings: { ...cur.settings },
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(fresh)); } catch {}
    emitCacheEvent('session', { userId: fresh.userId, isAnonymous: true });
    return fresh;
  }

  async function factoryResetLocalDevice() {
    try { localStorage.clear(); } catch {}
    try {
      const db = await openDB();
      db.close();
    } catch {}
    dbPromise = null;
    await new Promise(resolve => {
      try {
        const req = indexedDB.deleteDatabase(DB_NAME);
        req.onsuccess = () => resolve(true);
        req.onerror = () => resolve(false);
        req.onblocked = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map(k => caches.delete(k)));
      }
    } catch {}
  }

  // -------------------- CACHE OFFLINE 0MS DE ÍCONES (BASE64) --------------------
  let memIconsMap = (() => {
    try {
      const raw = localStorage.getItem(ICON_B64_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch {
      return {};
    }
  })();

  function getCachedIconDataUrl(appId) {
    return (appId && memIconsMap[appId]) ? memIconsMap[appId] : '';
  }

  function setCachedIconDataUrl(appId, dataUrl) {
    if (!appId || !dataUrl || !String(dataUrl).startsWith('data:')) return;
    memIconsMap[appId] = dataUrl;
    try { localStorage.setItem(ICON_B64_KEY, JSON.stringify(memIconsMap)); } catch {}
  }

  function removeCachedIconDataUrl(appId) {
    if (!appId || !memIconsMap[appId]) return;
    delete memIconsMap[appId];
    try { localStorage.setItem(ICON_B64_KEY, JSON.stringify(memIconsMap)); } catch {}
  }

  // -------------------- WORKSPACES INDEPENDENTES POR ESTILO DE TELA --------------------
  function makeEmptyScreenWorkspace() {
    return {
      pages: [{ id: 'page-1', items: [] }],
      currentPageId: 'page-1',
      homePageId: 'page-1'
    };
  }

  function loadWorkspaceBundle() {
    try {
      const raw = localStorage.getItem(WORKSPACE_KEY);
      if (!raw) return { workspaces: {}, updatedAt: 0 };
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return { workspaces: {}, updatedAt: 0 };
      // Se já está no formato multi-tela v1.2+:
      if (parsed.workspaces && typeof parsed.workspaces === 'object') {
        return {
          workspaces: parsed.workspaces,
          updatedAt: Number(parsed.updatedAt || 0)
        };
      }
      // Migração transparente do formato anterior (vai para o perfil 'mobile' sem perder nada!)
      if (Array.isArray(parsed.pages) && parsed.pages.length) {
        return {
          workspaces: {
            mobile: {
              pages: parsed.pages,
              currentPageId: parsed.currentPageId || parsed.pages[0].id,
              homePageId: parsed.homePageId || parsed.pages[0].id
            }
          },
          updatedAt: Number(parsed.updatedAt || 0)
        };
      }
      return { workspaces: {}, updatedAt: 0 };
    } catch {
      return { workspaces: {}, updatedAt: 0 };
    }
  }

  function loadWorkspace(fallback, screenKey = 'mobile') {
    const bundle = loadWorkspaceBundle();
    const hit = bundle.workspaces?.[screenKey];
    if (hit && Array.isArray(hit.pages) && hit.pages.length) {
      return {
        ...hit,
        workspaces: bundle.workspaces,
        updatedAt: bundle.updatedAt
      };
    }
    const base = fallback || makeEmptyScreenWorkspace();
    return {
      pages: JSON.parse(JSON.stringify(base.pages)),
      currentPageId: base.currentPageId,
      homePageId: base.homePageId,
      workspaces: bundle.workspaces,
      updatedAt: bundle.updatedAt
    };
  }

  function saveWorkspace(state, explicitTs = null, silent = false, screenKey = 'mobile') {
    try {
      const ts = explicitTs || Date.now();
      const bundle = loadWorkspaceBundle();
      const nextWorkspaces = {
        ...(bundle.workspaces || {}),
        ...(state.workspaces || {})
      };
      if (Array.isArray(state.pages)) {
        nextWorkspaces[screenKey] = {
          pages: state.pages,
          currentPageId: state.currentPageId,
          homePageId: state.homePageId || null,
          updatedAt: ts
        };
      }
      // Mantém `pages` espelhado no perfil mobile p/ retrocompatibilidade total
      const mobileSnap = nextWorkspaces.mobile || makeEmptyScreenWorkspace();
      localStorage.setItem(WORKSPACE_KEY, JSON.stringify({
        workspaces: nextWorkspaces,
        pages: mobileSnap.pages,
        currentPageId: mobileSnap.currentPageId,
        homePageId: mobileSnap.homePageId || null,
        updatedAt: ts
      }));
      if (!silent) emitCacheEvent('workspace', { updatedAt: ts, screenKey });
      return ts;
    } catch {
      return Date.now();
    }
  }

  // -------------------- ESTADOS DOS APPS & WIDGETS (MEMÓRIA 0MS + INDEXEDDB ILIMITADO) --------------------
  let memAppStates = (() => {
    try {
      const raw = localStorage.getItem(APP_STATES_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch {
      return {};
    }
  })();

  let memAppTimestamps = {};

  function mirrorSmallAppStatesToLocalStorage() {
    try {
      const slim = {};
      for (const [aId, kv] of Object.entries(memAppStates)) {
        if (!kv || typeof kv !== 'object') continue;
        const approxLen = JSON.stringify(kv).length;
        // Só espelha no localStorage estados até 450KB para boot 0ms dos widgets; estados gigantes vivem no IndexedDB!
        if (approxLen < 450000) slim[aId] = kv;
      }
      localStorage.setItem(APP_STATES_KEY, JSON.stringify(slim));
    } catch {}
  }

  async function persistAppStateToIDB(appId) {
    if (!appId) return;
    try {
      const db = await openDB();
      const kv = memAppStates[appId] || {};
      const updatedAt = memAppTimestamps[appId] || Date.now();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_APP_STATES, 'readwrite');
        tx.objectStore(STORE_APP_STATES).put({ appId, kv, updatedAt });
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
    } catch {}
  }

  async function hydrateAppStatesFromDB() {
    try {
      const db = await openDB();
      const rows = await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_APP_STATES, 'readonly');
        const req = tx.objectStore(STORE_APP_STATES).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
      let migratedToIdb = false;
      const seenInIdb = new Set();
      for (const row of rows) {
        if (!row?.appId || !row.kv || typeof row.kv !== 'object') continue;
        seenInIdb.add(row.appId);
        memAppStates[row.appId] = { ...(memAppStates[row.appId] || {}), ...row.kv };
        memAppTimestamps[row.appId] = row.updatedAt || Date.now();
      }
      // Garante que qualquer estado antigo que só estava no localStorage suba pro IndexedDB
      for (const aId of Object.keys(memAppStates)) {
        if (!seenInIdb.has(aId)) {
          migratedToIdb = true;
          await persistAppStateToIDB(aId);
        }
      }
      if (rows.length || migratedToIdb) mirrorSmallAppStatesToLocalStorage();
      return memAppStates;
    } catch {
      return memAppStates;
    }
  }

  function loadAllAppStates() {
    const clone = {};
    for (const [k, v] of Object.entries(memAppStates)) {
      if (v && typeof v === 'object') clone[k] = { ...v };
    }
    return clone;
  }

  function getAppUpdatedAt(appId) {
    return memAppTimestamps[appId] || 0;
  }

  function saveAllAppStates(allStates, silent = false) {
    memAppStates = {};
    const now = Date.now();
    for (const [aId, kv] of Object.entries(allStates || {})) {
      if (kv && typeof kv === 'object') {
        memAppStates[aId] = { ...kv };
        memAppTimestamps[aId] = now;
        persistAppStateToIDB(aId);
      }
    }
    mirrorSmallAppStatesToLocalStorage();
    if (!silent) emitCacheEvent('app-state', {});
  }

  function replaceSingleAppKVMap(appId, kvMap, explicitTs = null, silent = false) {
    if (!appId) return;
    memAppStates[appId] = (kvMap && typeof kvMap === 'object') ? { ...kvMap } : {};
    memAppTimestamps[appId] = explicitTs || Date.now();
    mirrorSmallAppStatesToLocalStorage();
    persistAppStateToIDB(appId);
    if (!silent) emitCacheEvent('app-state', { appId });
  }

  function getAppKVMap(appId) {
    if (!appId) return {};
    const map = memAppStates[appId];
    return (map && typeof map === 'object') ? { ...map } : {};
  }

  function setAppKV(appId, key, val, silent = false) {
    if (!appId || !key) return;
    if (!memAppStates[appId] || typeof memAppStates[appId] !== 'object') {
      memAppStates[appId] = {};
    }
    if (val === null || val === undefined) {
      delete memAppStates[appId][key];
    } else {
      memAppStates[appId][key] = String(val);
    }
    memAppTimestamps[appId] = Date.now();
    mirrorSmallAppStatesToLocalStorage();
    persistAppStateToIDB(appId);
    if (!silent) emitCacheEvent('app-state', { appId, key });
  }

  function clearAppKV(appId, silent = false) {
    if (!appId) return;
    memAppStates[appId] = {};
    memAppTimestamps[appId] = Date.now();
    mirrorSmallAppStatesToLocalStorage();
    persistAppStateToIDB(appId);
    if (!silent) emitCacheEvent('app-state', { appId });
  }

  function getMergedAppState(appId) {
    const kv = getAppKVMap(appId);
    const merged = {};
    for (const [k, rawVal] of Object.entries(kv)) {
      merged[k] = rawVal;
      try {
        const parsed = JSON.parse(rawVal);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          Object.assign(merged, parsed);
        } else {
          merged[k] = parsed;
        }
      } catch {}
    }
    return merged;
  }

  // -------------------- PACOTES DE APPS INSTALADOS (INDEXEDDB) --------------------
  async function saveAppPackage(pkg) {
    if (!pkg || !pkg.appId) throw new Error('appId obrigatório');
    if (pkg.iconDataUrl) setCachedIconDataUrl(pkg.appId, pkg.iconDataUrl);
    const db = await openDB();
    const now = Date.now();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PACKAGES, 'readwrite');
      const req = tx.objectStore(STORE_PACKAGES).put({
        ...pkg,
        installedAt: pkg.installedAt || now,
        updatedAt: now
      });
      req.onsuccess = () => {
        emitCacheEvent('package-saved', {
          appId: pkg.appId,
          version: pkg.version,
          remoteUpdatedAt: pkg.remoteUpdatedAt || null
        });
        resolve(req.result);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function getAppPackage(appId) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PACKAGES, 'readonly');
      const req = tx.objectStore(STORE_PACKAGES).get(appId);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function listInstalledApps() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PACKAGES, 'readonly');
      const req = tx.objectStore(STORE_PACKAGES).getAll();
      req.onsuccess = () => {
        const list = req.result || [];
        for (const p of list) {
          if (p?.appId && p?.iconDataUrl && !memIconsMap[p.appId]) {
            setCachedIconDataUrl(p.appId, p.iconDataUrl);
          }
        }
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function removeAppPackage(appId) {
    removeCachedIconDataUrl(appId);
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PACKAGES, 'readwrite');
      const req = tx.objectStore(STORE_PACKAGES).delete(appId);
      req.onsuccess = () => {
        emitCacheEvent('package-removed', { appId });
        resolve(true);
      };
      req.onerror = () => reject(req.error);
    });
  }

  return {
    getOrCreateSession,
    saveSession,
    resetToNewAnonymousSession,
    factoryResetLocalDevice,
    getCachedIconDataUrl,
    setCachedIconDataUrl,
    removeCachedIconDataUrl,
    loadWorkspaceBundle,
    loadWorkspace,
    saveWorkspace,
    hydrateAppStatesFromDB,
    loadAllAppStates,
    getAppUpdatedAt,
    saveAllAppStates,
    replaceSingleAppKVMap,
    getAppKVMap,
    setAppKV,
    clearAppKV,
    getMergedAppState,
    saveAppPackage,
    getAppPackage,
    listInstalledApps,
    removeAppPackage,
    emitCacheEvent
  };
})();

window.KaluStorage = KaluStorage;
