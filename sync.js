// ============================================================
// KALU SYNC v1.2.0 — MULTI-TELA, PUBLISHABLE KEY + RLS RPCS,
// PONTE UNIVERSAL KALU_BRIDGE (STORE / CRM / BAILEYS / IA)
// ============================================================
const KaluSync = (() => {
  let pulseTimer = null;
  let lastActiveTs = Date.now();
  let lastStoreSig = '';
  let lastAppDataSig = '';
  let pulseBusy = false;
  let pulseHooks = null;
  let lastPingMs = null;
  let rlsRpcAvailable = true; // Tenta RPC blindado primeiro; se ainda não rodou o SQL v1, usa fallback REST suave

  function getSupaHeaders(extra = {}) {
    const { anonKey } = window.KALU_CONFIG.supabase;
    if (!anonKey) return extra;
    const h = { 'apikey': anonKey, ...extra };
    // Chaves JWT clássicas (eyJ...) exigem Bearer; chaves modernas (sb_publishable_...) aceitam apikey puro ou Bearer
    if (String(anonKey).startsWith('eyJ')) {
      h['Authorization'] = `Bearer ${anonKey}`;
    }
    return h;
  }

  function getBaseSupaUrl() {
    const { url } = window.KALU_CONFIG.supabase;
    return String(url || '').trim().replace(/\/+$/, '');
  }

  function getBucketBase(appId) {
    const base = getBaseSupaUrl();
    const { appsBucket } = window.KALU_CONFIG.supabase;
    if (!base) return null;
    return `${base}/storage/v1/object/public/${appsBucket}/${encodeURIComponent(appId)}`;
  }

  function getSessionObj() {
    return window.KaluStorage.getOrCreateSession();
  }

  function getCurrentUserId() {
    return getSessionObj().userId;
  }

  async function fetchIconAsDataUrl(iconUrl) {
    if (!iconUrl || String(iconUrl).startsWith('data:')) return iconUrl || '';
    try {
      const res = await fetch(iconUrl);
      if (!res.ok) return '';
      const blob = await res.blob();
      return await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => resolve('');
        reader.readAsDataURL(blob);
      });
    } catch {
      return '';
    }
  }

  // Constrói o HTML vivo do app pre-injetando o estado isolado + KALU_BRIDGE Universal (para Store, IA, CRM, Baileys, Deep Links)
  function prepareAppLaunchHtml(rawHtml, appId, launchParams = null) {
    const kvSeed = window.KaluStorage ? window.KaluStorage.getAppKVMap(appId) : {};
    const sess = window.KaluStorage ? window.KaluStorage.getOrCreateSession() : {};
    const supaInfo = {
      url: window.KALU_CONFIG.supabase.url,
      anonKey: window.KALU_CONFIG.supabase.anonKey,
      appsBucket: window.KALU_CONFIG.supabase.appsBucket,
      storeTable: window.KALU_CONFIG.supabase.storeTable,
      appDataTable: window.KALU_CONFIG.supabase.appDataTable,
      userId: sess.userId || ''
    };
    const userInfo = {
      userId: sess.userId || '',
      codename: sess.codename || 'Operador',
      email: sess.email || '',
      role: sess.role || 'user',
      isAnonymous: sess.isAnonymous !== false,
      createdAt: sess.createdAt || Date.now()
    };
    const resolvedTheme = typeof window.kaluGetResolvedTheme === 'function'
      ? window.kaluGetResolvedTheme()
      : { mode: sess.settings?.themeMode || 'dark', resolved: 'dark', accent: sess.settings?.accentColor || '#c9a66b' };

    const seedJson = JSON.stringify(kvSeed).replace(/<\//g, '<\\/');
    const supaJson = JSON.stringify(supaInfo).replace(/<\//g, '<\\/');
    const userJson = JSON.stringify(userInfo).replace(/<\//g, '<\\/');
    const themeJson = JSON.stringify(resolvedTheme).replace(/<\//g, '<\\/');
    const paramsJson = JSON.stringify(launchParams || {}).replace(/<\//g, '<\\/');
    const safeAppId = String(appId).replace(/[^a-zA-Z0-9_-]/g, '-');

    const bridgeScript = `<script data-kalu-runtime="1">
      (function() {
        var APP_ID = ${JSON.stringify(safeAppId)};
        var _mem = ${seedJson} || {};
        window.KALU_SUPABASE = ${supaJson};
        window.KALU_USER = ${userJson};
        window.KALU_THEME = ${themeJson};
        window.KALU_LAUNCH_PARAMS = ${paramsJson};

        function applyInjectedTheme(th) {
          if (!th) return;
          window.KALU_THEME = th;
          try {
            var root = document.documentElement;
            root.dataset.kaluTheme = th.resolved || 'dark';
            if (th.accent) {
              root.style.setProperty('--gold', th.accent);
              root.style.setProperty('--kalu-accent', th.accent);
            }
            if (th.accentBright) {
              root.style.setProperty('--gold-bright', th.accentBright);
            }
          } catch (_) {}
        }
        applyInjectedTheme(window.KALU_THEME);

        function notifyHost(op, k, v) {
          try {
            parent.postMessage({ type: 'KALU_APP_KV', appId: APP_ID, op: op || 'set', k: k || '', v: v === undefined ? null : String(v) }, '*');
          } catch (_) {}
        }

        // ==================== KALU UNIVERSAL BRIDGE v1.0 (STORE, IA, CRM, BAILEYS, WIDGETS) ====================
        var _reqSeq = 0;
        var _pendingReqs = {};
        window.addEventListener('message', function(ev) {
          var d = ev && ev.data;
          if (!d) return;
          if (d.type === 'KALU_BRIDGE_RES' && d.reqId && _pendingReqs[d.reqId]) {
            var cb = _pendingReqs[d.reqId];
            delete _pendingReqs[d.reqId];
            if (d.ok === false) cb.reject(new Error(d.error || 'Erro Kalu Bridge'));
            else cb.resolve(d.result);
          } else if (d.type === 'KALU_HOST_EVENT') {
            if (d.payload && d.payload.kind === 'theme-changed' && d.payload.theme) {
              applyInjectedTheme(d.payload.theme);
            }
            try { window.dispatchEvent(new CustomEvent('kalu:host-event', { detail: d.payload || {} })); } catch (_) {}
          }
        });

        function callHost(action, payload) {
          return new Promise(function(resolve, reject) {
            var reqId = 'kb_' + (++_reqSeq) + '_' + Date.now();
            _pendingReqs[reqId] = { resolve: resolve, reject: reject };
            try {
              parent.postMessage({ type: 'KALU_BRIDGE_REQ', reqId: reqId, callerAppId: APP_ID, action: action, payload: payload || {} }, '*');
            } catch (err) {
              delete _pendingReqs[reqId];
              reject(err);
            }
            setTimeout(function() {
              if (_pendingReqs[reqId]) {
                delete _pendingReqs[reqId];
                reject(new Error('Timeout Kalu Bridge: ' + action));
              }
            }, 25000);
          });
        }

        window.KALU_BRIDGE = {
          appId: APP_ID,
          getLaunchParams: function() { return window.KALU_LAUNCH_PARAMS || {}; },
          toast: function(msg) { return callHost('toast', { msg: msg }); },
          haptic: function(ms) { return callHost('haptic', { ms: ms || 10 }); },
          goHome: function() { return callHost('go-home', {}); },
          openApp: function(targetAppId, params) { return callHost('open-app', { appId: targetAppId, params: params || {} }); },
          installApp: function(targetAppId, catalogItem) { return callHost('install-app', { appId: targetAppId, catalogItem: catalogItem || null }); },
          uninstallApp: function(targetAppId) { return callHost('uninstall-app', { appId: targetAppId }); },
          listInstalled: function() { return callHost('list-installed', {}); },
          getCatalog: function(forceRefresh) { return callHost('get-catalog', { force: !!forceRefresh }); },
          setAppBadge: function(targetAppId, badgeText) { return callHost('set-badge', { appId: targetAppId || APP_ID, badge: badgeText }); },
          // Módulos de Sistema (kalu-profile & kalu-widget-picker)
          getSession: function() { return callHost('get-session', {}); },
          registerAccount: function(data) { return callHost('register-account', data || {}); },
          checkLoginConflict: function(data) { return callHost('check-login-conflict', data || {}); },
          loginAccount: function(data) { return callHost('login-account', data || {}); },
          getScreenProfile: function() { return callHost('get-screen-profile', {}); },
          logoutAccount: function() { return callHost('logout-account', {}); },
          updateProfile: function(data) { return callHost('update-profile', data || {}); },
          setSystemSettings: function(settings) { return callHost('set-system-settings', { settings: settings || {} }); },
          setGridPreset: function(presetId, screenKey) { return callHost('set-grid-preset', { presetId: presetId, screenKey: screenKey || null }); },
          getProfileMedia: function() { return callHost('get-profile-media', {}); },
          setProfileMedia: function(mediaObj) { return callHost('set-profile-media', mediaObj || {}); },
          syncCloudNow: function() { return callHost('sync-cloud-now', {}); },
          refreshSystemCache: function() { return callHost('refresh-system-cache', {}); },
          exportBackup: function() { return callHost('export-backup', {}); },
          importBackup: function(jsonObj) { return callHost('import-backup', { data: jsonObj || null }); },
          factoryReset: function() { return callHost('factory-reset', {}); },
          listAvailableWidgets: function() { return callHost('list-available-widgets', {}); },
          addWidgetToHome: function(widgetId, sizeStr) { return callHost('add-widget-to-home', { widgetId: widgetId, size: sizeStr || null }); },
          // Acesso entre gavetas (para IA, CRM, Finanças e Widgets Nativos)
          readAppScope: function(scopeAppId) { return callHost('read-scope', { scopeAppId: scopeAppId }); },
          writeAppScopeKey: function(scopeAppId, key, val) { return callHost('write-scope-key', { scopeAppId: scopeAppId, key: key, val: val }); },
          wakeLock: function(enable) { return callHost('wake-lock', { enable: !!enable }); }
        };

        var _kaluStore = {
          getItem: function(k) {
            var key = String(k);
            return Object.prototype.hasOwnProperty.call(_mem, key) ? _mem[key] : null;
          },
          setItem: function(k, v) {
            var key = String(k);
            var val = String(v);
            _mem[key] = val;
            notifyHost('set', key, val);
          },
          removeItem: function(k) {
            var key = String(k);
            delete _mem[key];
            notifyHost('remove', key, null);
          },
          clear: function() {
            _mem = {};
            notifyHost('clear', '', null);
          },
          key: function(i) {
            return Object.keys(_mem)[i] || null;
          },
          get length() {
            return Object.keys(_mem).length;
          }
        };

        try {
          Object.defineProperty(window, 'localStorage', { get: function() { return _kaluStore; }, configurable: true });
        } catch (_) {
          try {
            var nativeLS = window.localStorage;
            if (nativeLS) {
              Object.keys(_mem).forEach(function(k) { try { nativeLS.setItem(k, _mem[k]); } catch (e) {} });
              var origSet = nativeLS.setItem.bind(nativeLS);
              var origRem = nativeLS.removeItem.bind(nativeLS);
              var origClr = nativeLS.clear.bind(nativeLS);
              nativeLS.setItem = function(k, v) { origSet(k, v); notifyHost('set', String(k), String(v)); };
              nativeLS.removeItem = function(k) { origRem(k); notifyHost('remove', String(k), null); };
              nativeLS.clear = function() { origClr(); notifyHost('clear', '', null); };
            }
          } catch (__) {}
        }

        try {
          Object.defineProperty(window, 'sessionStorage', { get: function() { return _kaluStore; }, configurable: true });
        } catch (_) {}

        try {
          var _bcTest = new BroadcastChannel('__kalu_test__');
          _bcTest.close();
        } catch (_) {
          window.BroadcastChannel = function(name) { this.name = name; this.onmessage = null; };
          window.BroadcastChannel.prototype.postMessage = function() {};
          window.BroadcastChannel.prototype.close = function() {};
          window.BroadcastChannel.prototype.addEventListener = function() {};
          window.BroadcastChannel.prototype.removeEventListener = function() {};
        }

        try {
          var _idbCheck = window.indexedDB;
          if (_idbCheck) _idbCheck.open('__kalu_idb_probe__');
        } catch (_) {
          var _fakeIdb = {
            open: function(dbName) {
              var req = { result: null, error: null, onupgradeneeded: null, onsuccess: null, onerror: null };
              setTimeout(function() {
                var makePrefix = function(storeName) { return '__idb_' + dbName + '_' + storeName + '_'; };
                var storeMaker = function(storeName) {
                  var pref = makePrefix(storeName);
                  return {
                    get: function(key) {
                      var r = { result: undefined, onsuccess: null, onerror: null };
                      setTimeout(function() {
                        var raw = _kaluStore.getItem(pref + String(key));
                        if (raw !== null && raw !== undefined) {
                          try { r.result = JSON.parse(raw); } catch (e) { r.result = raw; }
                        }
                        if (typeof r.onsuccess === 'function') r.onsuccess({ target: r });
                      }, 0);
                      return r;
                    },
                    put: function(val, key) {
                      var kName = key !== undefined ? String(key) : (val && (val.id || val.appId) ? String(val.id || val.appId) : 'default');
                      var r = { result: kName, onsuccess: null, onerror: null };
                      try { _kaluStore.setItem(pref + kName, JSON.stringify(val)); } catch (e) {}
                      setTimeout(function() {
                        if (typeof r.onsuccess === 'function') r.onsuccess({ target: r });
                      }, 0);
                      return r;
                    },
                    delete: function(key) {
                      var r = { onsuccess: null };
                      _kaluStore.removeItem(pref + String(key));
                      setTimeout(function() { if (typeof r.onsuccess === 'function') r.onsuccess({ target: r }); }, 0);
                      return r;
                    },
                    getAll: function() {
                      var r = { result: [], onsuccess: null };
                      setTimeout(function() {
                        var list = [];
                        Object.keys(_mem).forEach(function(fullK) {
                          if (fullK.indexOf(pref) === 0) {
                            try { list.push(JSON.parse(_mem[fullK])); } catch (e) { list.push(_mem[fullK]); }
                          }
                        });
                        r.result = list;
                        if (typeof r.onsuccess === 'function') r.onsuccess({ target: r });
                      }, 0);
                      return r;
                    }
                  };
                };
                var fakeDb = {
                  objectStoreNames: { contains: function() { return true; } },
                  createObjectStore: function() { return {}; },
                  transaction: function(sName) {
                    var tx = {
                      oncomplete: null,
                      onerror: null,
                      objectStore: function(n) {
                        var st = storeMaker(n || sName);
                        var origPut = st.put;
                        st.put = function(v, k) {
                          var pr = origPut(v, k);
                          setTimeout(function() { if (typeof tx.oncomplete === 'function') tx.oncomplete(); }, 2);
                          return pr;
                        };
                        return st;
                      }
                    };
                    return tx;
                  }
                };
                req.result = fakeDb;
                if (typeof req.onupgradeneeded === 'function') {
                  try { req.onupgradeneeded({ target: req }); } catch (e) {}
                }
                if (typeof req.onsuccess === 'function') req.onsuccess({ target: req });
              }, 0);
              return req;
            }
          };
          try { Object.defineProperty(window, 'indexedDB', { get: function() { return _fakeIdb; }, configurable: true }); } catch (__) {}
        }

        try {
          var _sw = navigator.serviceWorker;
          if (_sw) _sw.getRegistrations;
        } catch (_) {
          var _fakeSw = {
            register: function() { return Promise.resolve({ scope: './', update: function() {}, unregister: function() { return Promise.resolve(true); } }); },
            getRegistration: function() { return Promise.resolve(undefined); },
            getRegistrations: function() { return Promise.resolve([]); },
            ready: new Promise(function() {}),
            controller: null,
            addEventListener: function() {},
            removeEventListener: function() {}
          };
          try { Object.defineProperty(navigator, 'serviceWorker', { get: function() { return _fakeSw; }, configurable: true }); } catch (__) {
            try { Object.defineProperty(Navigator.prototype, 'serviceWorker', { get: function() { return _fakeSw; }, configurable: true }); } catch (___) {}
          }
        }
      })();
    <\/script>`;

    let out = String(rawHtml || '');
    if (/<head[^>]*>/i.test(out)) {
      out = out.replace(/<head[^>]*>/i, m => `${m}\n${bridgeScript}`);
    } else {
      out = `${bridgeScript}\n${out}`;
    }
    return out;
  }

  function injectBaseTagOnly(html, baseUrl) {
    let out = String(html || '');
    const baseTag = baseUrl && !/<base\s/i.test(out) ? `<base href="${baseUrl}/">` : '';
    if (!baseTag) return out;
    if (/<head[^>]*>/i.test(out)) {
      return out.replace(/<head[^>]*>/i, m => `${m}\n${baseTag}`);
    }
    return `${baseTag}\n${out}`;
  }

  // -------------------- CATÁLOGO KALU STORE + AUTO-INSTALAÇÃO NATIVA --------------------
  async function fetchStoreCatalog() {
    const base = getBaseSupaUrl();
    const { storeTable } = window.KALU_CONFIG.supabase;
    if (!base) throw new Error('Supabase não configurado');

    const t0 = performance.now();
    const res = await fetch(`${base}/rest/v1/${encodeURIComponent(storeTable || 'kalu_store')}?select=app_id,meta,updated_at&order=updated_at.desc`, {
      headers: getSupaHeaders()
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    lastPingMs = Math.max(1, Math.round(performance.now() - t0));
    const rows = await res.json();
    return (Array.isArray(rows) ? rows : []).map(r => {
      const m = (r && typeof r.meta === 'object' && r.meta) ? r.meta : {};
      return {
        appId: r.app_id,
        name: m.name || r.app_id,
        tagline: m.tagline || '',
        category: m.category || 'Geral',
        version: m.version || '0.1.0',
        iconUrl: m.icon_url || '',
        coverUrl: m.cover_url || m.icon_url || '',
        bentoSpan: m.bento_span || '1x1',
        featured: !!m.featured,
        isNative: !!m.is_native,
        systemUi: r.app_id === 'kalu-store' ? false : !!(m.system_ui || r.app_id === 'kalu-profile' || r.app_id === 'kalu-widget-picker'),
        transparent: !!(m.transparent || r.app_id === 'kalu-profile' || r.app_id === 'kalu-widget-picker'),
        widgetsOnly: !!m.widgets_only,
        allowedScreens: Array.isArray(m.allowed_screens) ? m.allowed_screens : [],
        widgetsCount: Number(m.widgets_count || 0),
        updatedAt: r.updated_at || null
      };
    });
  }

  async function pingCloudLatency() {
    const base = getBaseSupaUrl();
    const { storeTable } = window.KALU_CONFIG.supabase;
    if (!base) return null;
    try {
      const t0 = performance.now();
      const res = await fetch(`${base}/rest/v1/${encodeURIComponent(storeTable || 'kalu_store')}?select=app_id&limit=1`, {
        headers: getSupaHeaders()
      });
      if (!res.ok) return null;
      lastPingMs = Math.max(1, Math.round(performance.now() - t0));
      return lastPingMs;
    } catch {
      return null;
    }
  }

  function getLastPingMs() {
    return lastPingMs;
  }

  async function fetchAppWidgetsScript(baseUrl, widgetsFile = 'widgets.js') {
    if (!baseUrl) return '';
    try {
      const wRes = await fetch(`${baseUrl}/${widgetsFile}?t=${Date.now()}`);
      if (!wRes.ok) return '';
      const txt = await wRes.text();
      if (txt && txt.includes('KALU_WIDGETS')) return txt;
      return '';
    } catch {
      return '';
    }
  }

  async function downloadAppPackage(appId, catalogItem = null) {
    const baseUrl = getBucketBase(appId);
    if (!baseUrl) throw new Error('Supabase não configurado');

    const cacheBust = `?t=${Date.now()}`;
    const manifestRes = await fetch(`${baseUrl}/manifest.json${cacheBust}`);
    if (!manifestRes.ok) throw new Error('Manifesto não encontrado no bucket');
    const manifest = await manifestRes.json();

    const resolvedId = manifest.appId || manifest.id || appId;
    const isSystemUi = resolvedId === 'kalu-store' ? false : !!(catalogItem?.systemUi || manifest.systemUi || manifest.system_ui || resolvedId === 'kalu-profile' || resolvedId === 'kalu-widget-picker');
    const isTransparent = !!(catalogItem?.transparent || manifest.transparent || resolvedId === 'kalu-profile' || resolvedId === 'kalu-widget-picker');
    const isWidgetsOnly = !!(catalogItem?.widgetsOnly || manifest.widgetsOnly || manifest.widgets_only);
    const isNative = !!(catalogItem?.isNative || manifest.isNative || manifest.is_native || isSystemUi);
    let html = '';

    if (!isWidgetsOnly) {
      const entry = manifest.entry || 'bundle.html';
      let htmlRes = await fetch(`${baseUrl}/${entry}${cacheBust}`);
      if (!htmlRes.ok && entry !== 'index.html') {
        htmlRes = await fetch(`${baseUrl}/index.html${cacheBust}`);
      }
      if (!htmlRes.ok) throw new Error('HTML principal não encontrado');
      html = await htmlRes.text();
      html = injectBaseTagOnly(html, baseUrl);
    }

    const widgetsFile = manifest.widgetsFile || 'widgets.js';
    const widgetsCode = await fetchAppWidgetsScript(baseUrl, widgetsFile);

    let widgetsCss = typeof manifest.widgetsCss === 'string' ? manifest.widgetsCss : '';
    if (!widgetsCss && (isWidgetsOnly || widgetsCode)) {
      const cssFile = manifest.widgetsCssFile || (isWidgetsOnly ? 'styles.css' : '');
      if (cssFile) {
        try {
          const cRes = await fetch(`${baseUrl}/${cssFile}${cacheBust}`);
          if (cRes.ok) widgetsCss = await cRes.text();
        } catch {}
      }
    }

    const remoteIconUrl = catalogItem?.iconUrl
      || (manifest.iconFile ? `${baseUrl}/${manifest.iconFile}${cacheBust}` : '');

    const iconDataUrl = remoteIconUrl ? await fetchIconAsDataUrl(remoteIconUrl) : '';

    const pkg = {
      appId: manifest.appId || manifest.id || appId,
      name: catalogItem?.name || manifest.name || appId,
      version: catalogItem?.version || manifest.version || '0.1.0',
      category: catalogItem?.category || manifest.category || 'Geral',
      tagline: catalogItem?.tagline || manifest.tagline || '',
      isNative,
      systemUi: isSystemUi,
      transparent: isTransparent,
      widgetsOnly: isWidgetsOnly,
      allowedScreens: Array.isArray(catalogItem?.allowedScreens) ? catalogItem.allowedScreens : (Array.isArray(manifest.allowedScreens) ? manifest.allowedScreens : []),
      permissions: Array.isArray(manifest.permissions) ? manifest.permissions : [],
      iconUrl: remoteIconUrl,
      iconDataUrl: iconDataUrl || '',
      entryHtml: html,
      widgetsCode,
      widgetsCss,
      widgetsCheckedV2: true,
      widgets: Array.isArray(manifest.widgets) ? manifest.widgets : [],
      manifest,
      remoteUpdatedAt: catalogItem?.updatedAt || null
    };

    await window.KaluStorage.saveAppPackage(pkg);
    return pkg;
  }

  async function backfillMissingIconsAndWidgets(installedList = []) {
    let changed = false;
    for (const pkg of installedList) {
      if (!pkg?.appId) continue;
      let pkgChanged = false;

      if (!pkg.widgetsCheckedV2 || typeof pkg.widgetsCode !== 'string') {
        const baseUrl = getBucketBase(pkg.appId);
        if (baseUrl) {
          const wFile = pkg.manifest?.widgetsFile || 'widgets.js';
          pkg.widgetsCode = await fetchAppWidgetsScript(baseUrl, wFile);
          pkg.widgetsCheckedV2 = true;
          pkgChanged = true;
        }
      }

      if (!pkg.iconDataUrl && pkg.iconUrl && !String(pkg.iconUrl).startsWith('data:')) {
        const b64 = await fetchIconAsDataUrl(pkg.iconUrl);
        if (b64) {
          pkg.iconDataUrl = b64;
          window.KaluStorage.setCachedIconDataUrl(pkg.appId, b64);
          pkgChanged = true;
        }
      } else if (pkg.iconDataUrl && !window.KaluStorage.getCachedIconDataUrl(pkg.appId)) {
        window.KaluStorage.setCachedIconDataUrl(pkg.appId, pkg.iconDataUrl);
      }

      if (pkgChanged) {
        await window.KaluStorage.saveAppPackage(pkg);
        changed = true;
      }
    }
    return changed;
  }

  // -------------------- CONTAS HÍBRIDAS BLINDADAS POR RLS + SESSION_TOKEN --------------------
  async function callRpc(fnName, bodyObj) {
    const base = getBaseSupaUrl();
    if (!base) throw new Error('Supabase não configurado');
    const res = await fetch(`${base}/rest/v1/rpc/${encodeURIComponent(fnName)}`, {
      method: 'POST',
      headers: getSupaHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(bodyObj)
    });
    if (res.status === 404) {
      rlsRpcAvailable = false;
      const err = new Error('RPC_NOT_FOUND');
      err.code = 404;
      throw err;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function syncProfileMetadata() {
    const base = getBaseSupaUrl();
    if (!base) return false;
    const sess = getSessionObj();

    if (rlsRpcAvailable) {
      try {
        const out = await callRpc('kalu_sync_profile_rpc', {
          p_user_id: sess.userId,
          p_token: sess.sessionToken,
          p_codename: sess.codename || 'Operador',
          p_settings: sess.settings || {}
        });
        return !!(out && out.ok !== false);
      } catch (e) {
        if (e.code !== 404) return false;
      }
    }

    // Fallback legado caso o SQL v1.0 ainda não tenha sido rodado
    const { profilesTable } = window.KALU_CONFIG.supabase;
    const isoNow = new Date().toISOString();
    try {
      const res = await fetch(`${base}/rest/v1/${encodeURIComponent(profilesTable || 'kalu_profiles')}?on_conflict=user_id`, {
        method: 'POST',
        headers: getSupaHeaders({
          'Content-Type': 'application/json',
          'Prefer': 'resolution=merge-duplicates,return=minimal'
        }),
        body: JSON.stringify({
          user_id: sess.userId,
          codename: sess.codename || 'Operador',
          is_anonymous: sess.isAnonymous !== false,
          settings: sess.settings || {},
          updated_at: isoNow
        })
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  async function registerAccount({ email, password, codename }) {
    const base = getBaseSupaUrl();
    if (!base) throw new Error('Supabase não configurado');
    const sess = getSessionObj();

    const payload = {
      p_user_id: sess.userId,
      p_email: String(email || '').trim().toLowerCase(),
      p_password: String(password || ''),
      p_codename: String(codename || sess.codename || 'Operador').trim(),
      p_token: sess.sessionToken
    };

    let res = await fetch(`${base}/rest/v1/rpc/kalu_register_account`, {
      method: 'POST',
      headers: getSupaHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload)
    });

    // Compatibilidade automática se a função antiga de 4 argumentos ainda estiver no banco
    if (res.status === 404) {
      delete payload.p_token;
      res = await fetch(`${base}/rest/v1/rpc/kalu_register_account`, {
        method: 'POST',
        headers: getSupaHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload)
      });
    }

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const out = await res.json();
    if (!out || !out.ok) {
      throw new Error(out?.error || 'Não foi possível criar a conta');
    }

    const updated = window.KaluStorage.saveSession({
      userId: out.user_id || sess.userId,
      sessionToken: out.session_token || sess.sessionToken,
      email: out.email,
      codename: out.codename || codename || sess.codename || 'Operador',
      isAnonymous: false
    });
    await syncProfileMetadata();
    return updated;
  }

  async function loginAccount({ email, password }) {
    const base = getBaseSupaUrl();
    if (!base) throw new Error('Supabase não configurado');

    const res = await fetch(`${base}/rest/v1/rpc/kalu_login_account`, {
      method: 'POST',
      headers: getSupaHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        p_email: String(email || '').trim().toLowerCase(),
        p_password: String(password || '')
      })
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const out = await res.json();
    if (!out || !out.ok || !out.user_id) {
      throw new Error(out?.error || 'E-mail ou senha incorretos');
    }

    const updated = window.KaluStorage.saveSession({
      userId: out.user_id,
      sessionToken: out.session_token || undefined,
      email: out.email,
      codename: out.codename || 'Operador',
      role: out.role || 'user',
      isAnonymous: false,
      settings: (out.settings && typeof out.settings === 'object') ? out.settings : undefined
    });
    lastAppDataSig = '';
    return updated;
  }

  // -------------------- DADOS ISOLADOS POR USUÁRIO + APP (kalu_app_data VIA RPC BLINDADO) --------------------
  async function upsertAppDataRow(appId, dataObj) {
    const base = getBaseSupaUrl();
    const sess = getSessionObj();
    if (!base || !sess.userId || !appId) return false;

    if (rlsRpcAvailable) {
      try {
        const out = await callRpc('kalu_upsert_app_data_rpc', {
          p_user_id: sess.userId,
          p_token: sess.sessionToken,
          p_app_id: appId,
          p_data: dataObj
        });
        return !!(out && out.ok !== false);
      } catch (e) {
        if (e.code !== 404) return false;
      }
    }

    const { appDataTable } = window.KALU_CONFIG.supabase;
    const res = await fetch(`${base}/rest/v1/${encodeURIComponent(appDataTable || 'kalu_app_data')}?on_conflict=user_id,app_id`, {
      method: 'POST',
      headers: getSupaHeaders({
        'Content-Type': 'application/json',
        'Prefer': 'resolution=merge-duplicates,return=minimal'
      }),
      body: JSON.stringify({
        user_id: sess.userId,
        app_id: appId,
        data: dataObj,
        updated_at: new Date().toISOString()
      })
    });
    return res.ok;
  }

  async function pushSingleAppState(appId, kvMap = null) {
    const kv = kvMap || window.KaluStorage.getAppKVMap(appId);
    const rawStr = JSON.stringify(kv || {});
    if (rawStr.length > 3800000) return false;
    const clientUpdatedAt = window.KaluStorage.getAppUpdatedAt(appId) || Date.now();
    try {
      return await upsertAppDataRow(appId, { kv, clientUpdatedAt });
    } catch {
      return false;
    }
  }

  function sanitizePagesForCloud(pages) {
    return (pages || []).map(p => ({
      ...p,
      items: (p.items || []).map(it => {
        if (it.type === 'app' && it.iconUrl && String(it.iconUrl).startsWith('data:')) {
          const copy = { ...it };
          delete copy.iconUrl;
          return copy;
        }
        if (it.type === 'folder' && Array.isArray(it.apps)) {
          return {
            ...it,
            apps: it.apps.map(a => {
              if (a?.iconUrl && String(a.iconUrl).startsWith('data:')) {
                const ac = { ...a };
                delete ac.iconUrl;
                return ac;
              }
              return a;
            })
          };
        }
        return it;
      })
    }));
  }

  function sanitizeWorkspacesMapForCloud(wsMap) {
    const out = {};
    for (const [sKey, ws] of Object.entries(wsMap || {})) {
      if (!ws || !Array.isArray(ws.pages)) continue;
      out[sKey] = {
        pages: sanitizePagesForCloud(ws.pages),
        currentPageId: ws.currentPageId || ws.pages[0]?.id || 'page-1',
        homePageId: ws.homePageId || ws.pages[0]?.id || 'page-1',
        updatedAt: ws.updatedAt || Date.now()
      };
    }
    return out;
  }

  async function pushCloudState(workspacePayload, includeAllAppStates = false) {
    await syncProfileMetadata().catch(() => {});

    const bundle = window.KaluStorage.loadWorkspaceBundle ? window.KaluStorage.loadWorkspaceBundle() : { workspaces: {} };
    const cleanWorkspaces = sanitizeWorkspacesMapForCloud(bundle.workspaces);
    const mobileFallback = cleanWorkspaces.mobile || {
      pages: sanitizePagesForCloud(workspacePayload.pages),
      currentPageId: workspacePayload.currentPageId,
      homePageId: workspacePayload.homePageId
    };

    const installed = await window.KaluStorage.listInstalledApps().catch(() => []);
    const dataPayload = {
      workspaces: cleanWorkspaces,
      pages: mobileFallback.pages,
      currentPageId: mobileFallback.currentPageId,
      homePageId: mobileFallback.homePageId,
      clientUpdatedAt: workspacePayload.updatedAt || bundle.updatedAt || Date.now(),
      installed: installed.map(a => ({
        appId: a.appId,
        name: a.name,
        version: a.version,
        isNative: !!a.isNative,
        systemUi: !!a.systemUi,
        transparent: !!a.transparent,
        widgetsOnly: !!a.widgetsOnly,
        allowedScreens: Array.isArray(a.allowedScreens) ? a.allowedScreens : [],
        iconUrl: (a.iconUrl && !String(a.iconUrl).startsWith('data:')) ? a.iconUrl : '',
        installedAt: a.installedAt || Date.now()
      }))
    };

    const ok = await upsertAppDataRow('kalu-workspace', dataPayload);

    if (includeAllAppStates) {
      const allStates = window.KaluStorage.loadAllAppStates();
      for (const [aId, kv] of Object.entries(allStates)) {
        if (aId && kv && Object.keys(kv).length > 0) {
          await pushSingleAppState(aId, kv).catch(() => {});
        }
      }
    }

    return ok;
  }

  async function pullCloudState() {
    const base = getBaseSupaUrl();
    const sess = getSessionObj();
    if (!base || !sess.userId) return null;

    let rows = null;
    if (rlsRpcAvailable) {
      try {
        const out = await callRpc('kalu_pull_app_data_rpc', {
          p_user_id: sess.userId,
          p_token: sess.sessionToken
        });
        rows = Array.isArray(out) ? out : null;
      } catch (e) {
        if (e.code !== 404) return null;
      }
    }

    if (rows === null) {
      const { appDataTable } = window.KALU_CONFIG.supabase;
      const res = await fetch(
        `${base}/rest/v1/${encodeURIComponent(appDataTable || 'kalu_app_data')}?user_id=eq.${encodeURIComponent(sess.userId)}&select=app_id,data,updated_at`,
        { headers: getSupaHeaders() }
      );
      if (!res.ok) return null;
      rows = await res.json();
    }

    if (!Array.isArray(rows) || !rows.length) return null;

    let workspaceRow = null;
    const appRows = [];
    for (const r of rows) {
      if (r.app_id === 'kalu-workspace') workspaceRow = r;
      else if (r.app_id) appRows.push(r);
    }
    lastAppDataSig = rows.map(r => `${r.app_id}:${r.updated_at}`).sort().join('|');
    return { workspaceRow, appRows };
  }

  async function fetchRemoteAppDataSig() {
    const base = getBaseSupaUrl();
    const sess = getSessionObj();
    if (!base || !sess.userId) return '';

    if (rlsRpcAvailable) {
      try {
        const out = await callRpc('kalu_check_app_data_sig_rpc', {
          p_user_id: sess.userId,
          p_token: sess.sessionToken
        });
        return typeof out === 'string' ? out : (out?.sig || '');
      } catch (e) {
        if (e.code !== 404) return '';
      }
    }

    const { appDataTable } = window.KALU_CONFIG.supabase;
    const cRes = await fetch(
      `${base}/rest/v1/${encodeURIComponent(appDataTable || 'kalu_app_data')}?user_id=eq.${encodeURIComponent(sess.userId)}&select=app_id,updated_at`,
      { headers: getSupaHeaders() }
    );
    if (!cRes.ok) return '';
    const cRows = await cRes.json();
    return (Array.isArray(cRows) ? cRows : []).map(r => `${r.app_id}:${r.updated_at}`).sort().join('|');
  }

  async function syncNativeApps(remoteCatalog = []) {
    if (!Array.isArray(remoteCatalog)) return { updatedPkgs: [], removedIds: [] };
    const updatedPkgs = [];
    const catalogIds = new Set(remoteCatalog.map(c => c.appId));

    const installedList = await window.KaluStorage.listInstalledApps().catch(() => []);
    const removedIds = [];
    for (const inst of installedList) {
      if (!inst?.appId) continue;
      if (window.getSystemApp?.(inst.appId)?.system) continue;
      if (!catalogIds.has(inst.appId)) {
        removedIds.push(inst.appId);
      }
    }

    // Ordena para que `kalu-store` seja baixada primeiro (garantindo o slot (0,0) na Home!)
    const sortedCatalog = remoteCatalog.slice().sort((a, b) => {
      if (a.appId === 'kalu-store') return -1;
      if (b.appId === 'kalu-store') return 1;
      return 0;
    });

    const toDownload = [];
    for (const item of sortedCatalog) {
      const exists = await window.KaluStorage.getAppPackage(item.appId);
      const shouldInstallNative = (item.isNative || item.systemUi || item.widgetsOnly || item.appId === 'kalu-store' || item.appId === 'kalu-profile' || item.appId === 'kalu-widget-picker') && !exists;
      const shouldAutoUpdate = exists && (
        exists.version !== item.version ||
        (item.updatedAt && exists.remoteUpdatedAt && item.updatedAt !== exists.remoteUpdatedAt) ||
        (item.widgetsCount > 0 && !exists.widgetsCode) ||
        (!!item.isNative !== !!exists.isNative)
      );
      if (shouldInstallNative || shouldAutoUpdate) {
        toDownload.push(item);
      }
    }

    // Baixa pacotes nativos em paralelo mantendo a ordem de prioridade
    const downloaded = await Promise.all(
      toDownload.map(item => downloadAppPackage(item.appId, item).catch(() => null))
    );
    for (const pkg of downloaded) {
      if (pkg) updatedPkgs.push(pkg);
    }

    return { updatedPkgs, removedIds };
  }

  // -------------------- PULSO ELÁSTICO (3S ATIVO ↔ 15S CRUZEIRO) --------------------
  function bumpActivity() {
    lastActiveTs = Date.now();
  }

  async function runElasticPulse() {
    clearTimeout(pulseTimer);
    if (document.hidden || !pulseHooks) return;

    const base = getBaseSupaUrl();
    const { storeTable } = window.KALU_CONFIG.supabase;
    const userId = getCurrentUserId();
    const overlayActive = !!pulseHooks.isOverlayOpen?.();
    const idleMs = Date.now() - lastActiveTs;
    let nextInterval = (overlayActive || idleMs < 45000) ? 3000 : 15000;

    if (base && !pulseBusy) {
      pulseBusy = true;
      try {
        const t0 = performance.now();
        const sRes = await fetch(
          `${base}/rest/v1/${encodeURIComponent(storeTable || 'kalu_store')}?select=app_id,updated_at&order=updated_at.desc&limit=60`,
          { headers: getSupaHeaders() }
        );
        if (sRes.ok) {
          lastPingMs = Math.max(1, Math.round(performance.now() - t0));
          const sRows = await sRes.json();
          const sig = (Array.isArray(sRows) ? sRows : []).map(r => `${r.app_id}:${r.updated_at}`).join('|');
          if (sig !== lastStoreSig) {
            const wasEmpty = !lastStoreSig;
            lastStoreSig = sig;
            bumpActivity();
            nextInterval = 3000;
            const catalog = await fetchStoreCatalog();
            const { updatedPkgs, removedIds } = await syncNativeApps(catalog);
            pulseHooks.onCatalogSynced?.(catalog, updatedPkgs, removedIds, wasEmpty);
          }
        }

        if (userId) {
          const remoteSig = await fetchRemoteAppDataSig();
          if (remoteSig && remoteSig !== lastAppDataSig) {
            lastAppDataSig = remoteSig;
            const fullBundle = await pullCloudState();
            if (fullBundle) {
              bumpActivity();
              nextInterval = 3000;
              pulseHooks.onCloudSynced?.(fullBundle);
            }
          }
        }
      } catch {}
      pulseBusy = false;
    }

    pulseTimer = setTimeout(runElasticPulse, nextInterval);
  }

  function startRealtimeEngine(hooks) {
    pulseHooks = hooks;
    document.addEventListener('pointerdown', bumpActivity, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        bumpActivity();
        runElasticPulse();
      } else {
        clearTimeout(pulseTimer);
      }
    });
    runElasticPulse();
  }

  return {
    fetchIconAsDataUrl,
    prepareAppLaunchHtml,
    fetchStoreCatalog,
    pingCloudLatency,
    getLastPingMs,
    downloadAppPackage,
    backfillMissingIconsAndWidgets,
    syncProfileMetadata,
    registerAccount,
    loginAccount,
    pushSingleAppState,
    pushCloudState,
    pullCloudState,
    syncNativeApps,
    startRealtimeEngine,
    bumpActivity
  };
})();

window.KaluSync = KaluSync;
