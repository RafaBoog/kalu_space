// ============================================================
// KALU WIDGETS v1.2.0 — TRAVAS POR ESTILO DE TELA & MOTOR UNIVERSAL
// Motor Universal para Pacotes de Widgets do Supabase (Headless / Apps)
// ============================================================
const WIDGET_DEFINITIONS = [];

const evaluatedWidgetScripts = new Map();
let batteryInfo = { level: null, charging: false };
let activeWakeLock = null;

async function setScreenWakeLock(enable) {
  if (!('wakeLock' in navigator)) return false;
  try {
    if (enable && !activeWakeLock) {
      activeWakeLock = await navigator.wakeLock.request('screen');
      activeWakeLock.addEventListener('release', () => { activeWakeLock = null; });
      return true;
    }
    if (!enable && activeWakeLock) {
      await activeWakeLock.release();
      activeWakeLock = null;
      return true;
    }
  } catch {}
  return false;
}

if (typeof navigator !== 'undefined' && typeof navigator.getBattery === 'function') {
  navigator.getBattery().then(bat => {
    const syncBat = () => {
      batteryInfo = {
        level: Math.round((bat.level ?? 1) * 100),
        charging: !!bat.charging
      };
      refreshAllLiveWidgets(true);
    };
    syncBat();
    bat.addEventListener('levelchange', syncBat);
    bat.addEventListener('chargingchange', syncBat);
  }).catch(() => {});
}

function hapticFeedback(ms = 10) {
  if (typeof window.kaluHaptic === 'function') {
    window.kaluHaptic(ms);
  } else if (navigator.vibrate) {
    try { navigator.vibrate(ms); } catch {}
  }
}

function parseSizeKey(sizeStr = '2x2') {
  const [w, h] = String(sizeStr).toLowerCase().split('x').map(n => parseInt(n, 10) || 2);
  return { w: Math.max(1, w), h: Math.max(1, h) };
}

function getWidgetDefinition(widgetId) {
  return WIDGET_DEFINITIONS.find(w => w.widgetId === widgetId) || null;
}

function isWidgetAllowedOnScreen(def, screenKey = 'mobile') {
  if (!def) return false;
  const allowed = def.screens || def.allowedScreens;
  if (!Array.isArray(allowed) || !allowed.length) return true;
  return allowed.map(x => String(x).toLowerCase()).includes(String(screenKey || 'mobile').toLowerCase());
}

function getWidgetSizeLimits(def, screenKey = 'mobile', gridCols = 5, gridRows = 9) {
  const perScreen = (def?.screenLimits && typeof def.screenLimits === 'object') ? def.screenLimits[screenKey] : null;
  const minRaw = perScreen?.minSize || def?.minSize || '2x1';
  const maxRaw = perScreen?.maxSize || def?.maxSize || `${gridCols}x${gridRows}`;
  const minParsed = parseSizeKey(minRaw);
  const maxParsed = parseSizeKey(maxRaw);
  const minW = Math.max(1, Math.min(gridCols, minParsed.w));
  const minH = Math.max(1, Math.min(gridRows, minParsed.h));
  const maxW = Math.max(minW, Math.min(gridCols, maxParsed.w));
  const maxH = Math.max(minH, Math.min(gridRows, maxParsed.h));
  return { minW, minH, maxW, maxH };
}

function getWidgetMinSize(def, screenKey = 'mobile', gridCols = 5, gridRows = 9) {
  const lim = getWidgetSizeLimits(def, screenKey, gridCols, gridRows);
  return { minW: lim.minW, minH: lim.minH };
}

function mountPackageWidgetCss(appId, cssText) {
  if (!appId) return;
  const sel = `style[data-kalu-wcss="${appId}"]`;
  let st = document.head.querySelector(sel);
  if (!cssText || !cssText.trim()) {
    if (st) st.remove();
    return;
  }
  if (!st) {
    st = document.createElement('style');
    st.dataset.kaluWcss = appId;
    document.head.append(st);
  }
  if (st.textContent !== cssText) st.textContent = cssText;
}

function parsePackageWidgetsScript(code) {
  if (!code || typeof code !== 'string') return [];
  const prev = window.KALU_WIDGETS;
  try {
    window.KALU_WIDGETS = undefined;
    const fn = new Function('window', `${code}\n;return window.KALU_WIDGETS;`);
    const out = fn(window);
    const list = Array.isArray(out) ? out : (Array.isArray(window.KALU_WIDGETS) ? window.KALU_WIDGETS : []);
    window.KALU_WIDGETS = prev;
    return list;
  } catch {
    window.KALU_WIDGETS = prev;
    return [];
  }
}

function registerPackageWidgets(pkg) {
  if (!pkg || !pkg.appId) return;
  if (typeof pkg.widgetsCss === 'string' && pkg.widgetsCss.trim()) {
    mountPackageWidgetCss(pkg.appId, pkg.widgetsCss);
  }
  const sig = `${pkg.version || ''}:${(pkg.widgetsCode || '').length}:${(pkg.widgetsCss || '').length}`;
  let extracted = [];

  if (pkg.widgetsCode && pkg.widgetsCode.trim()) {
    if (evaluatedWidgetScripts.get(pkg.appId) === sig) {
      for (const w of WIDGET_DEFINITIONS) {
        if (w.appId === pkg.appId && !w.customSource) {
          w.sourceName = pkg.widgetsOnly ? (w.sourceName || 'Kalu') : (pkg.name || pkg.appId);
        }
      }
      return;
    }
    extracted = parsePackageWidgetsScript(pkg.widgetsCode);
    evaluatedWidgetScripts.set(pkg.appId, sig);
  } else if (Array.isArray(pkg.widgets) && pkg.widgets.length) {
    extracted = pkg.widgets;
  }

  if (!extracted.length) return;

  for (const w of extracted) {
    if (!w || !w.widgetId) continue;
    const customSource = !!w.sourceName;
    const resolvedSource = w.sourceName || (pkg.widgetsOnly ? 'Kalu' : (pkg.name || pkg.appId || 'App'));
    const pkgScreens = Array.isArray(pkg.allowedScreens) && pkg.allowedScreens.length
      ? pkg.allowedScreens
      : (Array.isArray(pkg.manifest?.allowedScreens) && pkg.manifest.allowedScreens.length ? pkg.manifest.allowedScreens : null);
    const entry = {
      ...w,
      screens: Array.isArray(w.screens) && w.screens.length ? w.screens : (pkgScreens || undefined),
      appId: pkg.appId,
      customSource,
      sourceName: resolvedSource
    };
    const idx = WIDGET_DEFINITIONS.findIndex(x => x.widgetId === w.widgetId);
    if (idx >= 0) WIDGET_DEFINITIONS[idx] = entry;
    else WIDGET_DEFINITIONS.push(entry);
  }
}

function unregisterPackageWidgets(appId) {
  if (!appId) return;
  evaluatedWidgetScripts.delete(appId);
  mountPackageWidgetCss(appId, '');
  for (let i = WIDGET_DEFINITIONS.length - 1; i >= 0; i--) {
    if (WIDGET_DEFINITIONS[i].appId === appId) {
      WIDGET_DEFINITIONS.splice(i, 1);
    }
  }
}

function escW(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function createExternalWidgetContext(def, itemId, isPreview, rerenderSelf) {
  const appId = def?.appId || 'kalu-widgets';
  return {
    appId,
    itemId,
    isPreview: !!isPreview,
    icons: window.KALU_ICONS || {},
    haptic(pattern = 10) {
      if (!isPreview) hapticFeedback(pattern);
    },
    toast(msg) {
      if (!isPreview) window.kaluToast?.(msg);
    },
    wakeLock(enable) {
      if (!isPreview) return setScreenWakeLock(!!enable);
      return Promise.resolve(false);
    },
    async copy(text, msg = 'Copiado!') {
      if (isPreview) return;
      try { await navigator.clipboard.writeText(String(text ?? '')); } catch {}
      hapticFeedback(10);
      if (msg) window.kaluToast?.(msg);
    },
    async fetchJson(url, opts) {
      const r = await fetch(url, opts);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    },
    getBattery() {
      return { ...batteryInfo };
    },
    getUser() {
      const s = window.KaluStorage?.getOrCreateSession?.() || {};
      return {
        userId: s.userId || '',
        codename: s.codename || 'Operador',
        isAnonymous: s.isAnonymous !== false
      };
    },
    getSystemStats() {
      return {
        online: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
        pingMs: window.KaluSync?.getLastPingMs?.() || null,
        installedApps: window.kaluInstalledCount || 0,
        battery: { ...batteryInfo }
      };
    },
    async pingCloud() {
      if (isPreview) return null;
      const ms = await window.KaluSync?.pingCloudLatency?.();
      rerenderSelf();
      return ms;
    },
    getState() {
      if (!appId || !window.KaluStorage) return {};
      return window.KaluStorage.getMergedAppState(appId);
    },
    getKV(key) {
      if (!appId || !window.KaluStorage) return null;
      const map = window.KaluStorage.getAppKVMap(appId);
      return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null;
    },
    setKV(key, val) {
      if (isPreview || !appId || !key || !window.KaluStorage) return;
      const serialized = (val === null || val === undefined)
        ? null
        : (typeof val === 'string' ? val : JSON.stringify(val));
      window.KaluStorage.setAppKV(appId, key, serialized, false);
      window.KaluSync?.pushSingleAppState(appId).catch(() => {});
      rerenderSelf();
    },
    patchKey(key, updater) {
      if (isPreview || !appId || !key || !window.KaluStorage) return;
      const raw = this.getKV(key);
      let current = {};
      if (raw) {
        try { current = JSON.parse(raw) || {}; } catch { current = {}; }
      }
      const next = typeof updater === 'function'
        ? updater(current)
        : { ...current, ...(updater || {}) };
      this.setKV(key, next);
    },
    // Permite a widgets de IA / CRM / Finanças ler ou gravar numa gaveta compartilhada
    readScope(targetScopeId) {
      if (!targetScopeId || !window.KaluStorage) return {};
      return window.KaluStorage.getMergedAppState(targetScopeId);
    },
    writeScopeKey(targetScopeId, key, val) {
      if (isPreview || !targetScopeId || !key || !window.KaluStorage) return;
      const serialized = (val === null || val === undefined)
        ? null
        : (typeof val === 'string' ? val : JSON.stringify(val));
      window.KaluStorage.setAppKV(targetScopeId, key, serialized, false);
      window.KaluSync?.pushSingleAppState(targetScopeId).catch(() => {});
      rerenderSelf();
    },
    openApp(targetAppId = null, params = null) {
      const dest = targetAppId || appId;
      if (!isPreview && dest && typeof window.kaluOpenApp === 'function') {
        window.kaluOpenApp(dest, params);
      }
    }
  };
}

function applyWidgetVariantClasses(containerEl, widgetId, wSize, hSize) {
  const def = getWidgetDefinition(widgetId);
  const variant = def?.variant || 'card';
  containerEl.classList.toggle('variant-frameless', variant === 'frameless');
  containerEl.classList.toggle('variant-pill', variant === 'pill');
  containerEl.classList.toggle('size-h1', Number(hSize) === 1);
  containerEl.classList.toggle('size-w1', Number(wSize) === 1);
}

function buildWidgetInnerDom(body, widgetId, wSize, hSize, itemId = '', isPreview = false) {
  // Se o usuário estiver digitando num input/textarea dentro do widget, não sobrescreve o foco!
  if (!isPreview && body.contains(document.activeElement)) {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement?.isContentEditable) {
      return;
    }
  }

  const def = getWidgetDefinition(widgetId);
  if (def && typeof def.render === 'function') {
    const appState = (def.appId && window.KaluStorage?.getMergedAppState)
      ? window.KaluStorage.getMergedAppState(def.appId)
      : {};
    const ctx = createExternalWidgetContext(def, itemId, isPreview, () => {
      buildWidgetInnerDom(body, widgetId, wSize, hSize, itemId, isPreview);
    });
    try {
      def.render(body, { w: wSize, h: hSize }, appState, ctx);
      return;
    } catch {}
  }

  body.innerHTML = `
    <div class="w-card-head">
      <span class="w-card-dot"></span>
      <span class="w-card-badge">${escW(def?.title || widgetId || 'WIDGET')}</span>
    </div>
    <div style="margin-top:auto;font-size:10px;color:var(--muted)">Sincronizando widget...</div>
  `;
}

function renderWidgetContent(el, it) {
  el.classList.add('is-widget');
  applyWidgetVariantClasses(el, it.widgetId, it.w, it.h);
  let body = el.querySelector('.widget-body');
  if (!body) {
    body = document.createElement('div');
    body.className = 'widget-body';
    const firstHandle = el.querySelector('.resize-frame, .resize-handle');
    if (firstHandle) el.insertBefore(body, firstHandle);
    else el.append(body);
  }
  buildWidgetInnerDom(body, it.widgetId, it.w, it.h, it.id, false);
}

function renderWidgetPreview(container, def, customSizeStr = null) {
  if (!container || !def) return;
  const sz = parseSizeKey(customSizeStr || def.defaultSize || '2x2');
  applyWidgetVariantClasses(container, def.widgetId, sz.w, sz.h);
  buildWidgetInnerDom(container, def.widgetId, sz.w, sz.h, 'preview-' + def.widgetId, true);
}

function refreshAllLiveWidgets(onlyTelemetry = false) {
  document.querySelectorAll('#items .item.is-widget').forEach(el => {
    const wid = el.dataset.widgetId;
    const def = getWidgetDefinition(wid);
    if (!def) return;
    if (onlyTelemetry && !def.liveTick && !def.telemetry) return;
    const w = Number(el.dataset.w || 2);
    const h = Number(el.dataset.h || 2);
    applyWidgetVariantClasses(el, wid, w, h);
    const body = el.querySelector('.widget-body');
    if (body) buildWidgetInnerDom(body, wid, w, h, el.dataset.id || '', false);
  });
}

function refreshSpecificNativeWidgets(targetWidgetId = null) {
  document.querySelectorAll('#items .item.is-widget').forEach(el => {
    if (!targetWidgetId || el.dataset.widgetId === targetWidgetId) {
      const w = Number(el.dataset.w || 2);
      const h = Number(el.dataset.h || 2);
      applyWidgetVariantClasses(el, el.dataset.widgetId, w, h);
      const body = el.querySelector('.widget-body');
      if (body) buildWidgetInnerDom(body, el.dataset.widgetId, w, h, el.dataset.id || '', false);
    }
  });
}

// Pulso universal de 1s para qualquer widget do Supabase que declare `liveTick: true` (relógios, cronómetros, radares)
setInterval(() => {
  if (document.hidden) return;
  document.querySelectorAll('#items .item.is-widget').forEach(el => {
    const def = getWidgetDefinition(el.dataset.widgetId);
    if (def?.liveTick) {
      const w = Number(el.dataset.w || 2);
      const h = Number(el.dataset.h || 2);
      const body = el.querySelector('.widget-body');
      if (body) buildWidgetInnerDom(body, def.widgetId, w, h, el.dataset.id || '', false);
    }
  });
}, 1000);

window.WIDGET_DEFINITIONS = WIDGET_DEFINITIONS;
window.setScreenWakeLock = setScreenWakeLock;
window.parseSizeKey = parseSizeKey;
window.getWidgetDefinition = getWidgetDefinition;
window.isWidgetAllowedOnScreen = isWidgetAllowedOnScreen;
window.getWidgetSizeLimits = getWidgetSizeLimits;
window.getWidgetMinSize = getWidgetMinSize;
window.registerPackageWidgets = registerPackageWidgets;
window.unregisterPackageWidgets = unregisterPackageWidgets;
window.renderWidgetContent = renderWidgetContent;
window.renderWidgetPreview = renderWidgetPreview;
window.refreshSpecificNativeWidgets = refreshSpecificNativeWidgets;
