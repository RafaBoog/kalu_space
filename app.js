// ============================================================
// KALU v1.4.4 — 4 TELAS × 2 GRADES, TEMAS MUTÁVEIS & MULTITAREFA
// ============================================================
let MAX_PAGES = window.KALU_CONFIG.grid.maxPages || 12;
const SYSTEM_MEDIA_APP_ID = 'kalu-system-media';

function detectScreenProfile() {
  const w = window.innerWidth || 390;
  const h = window.innerHeight || 844;
  const minSide = Math.min(w, h);
  const maxSide = Math.max(w, h);
  const isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
  const scr = window.KALU_CONFIG.screens || {};

  let key = 'notebook';
  if (minSide < 600 && w < 900) key = 'mobile';
  else if ((isTouch && maxSide <= 1380) || (w >= 600 && w < 1100)) key = 'tablet';
  else if (w >= 1760) key = 'desktop';

  const cfg = scr[key] || { id: key, label: key, gap: 8, presets: { max: { id: 'max', label: '5×9', cols: 5, rows: 9 } } };
  const sess = window.KaluStorage ? window.KaluStorage.getOrCreateSession() : null;
  const savedPresetId = sess?.settings?.gridPresets?.[key] || 'max';
  const preset = cfg.presets?.[savedPresetId] || cfg.presets?.max || { id: 'max', label: '5×9', cols: 5, rows: 9 };
  const isPortrait = h > w;
  const cols = (key === 'tablet' && isPortrait && preset.portraitCols) ? preset.portraitCols : preset.cols;
  const rows = (key === 'tablet' && isPortrait && preset.portraitRows) ? preset.portraitRows : preset.rows;

  const presetsList = Object.values(cfg.presets || {}).map(pr => ({
    id: pr.id,
    label: (key === 'tablet' && isPortrait && pr.portraitCols) ? `${pr.portraitCols}×${pr.portraitRows}` : pr.label,
    cols: (key === 'tablet' && isPortrait && pr.portraitCols) ? pr.portraitCols : pr.cols,
    rows: (key === 'tablet' && isPortrait && pr.portraitRows) ? pr.portraitRows : pr.rows
  }));

  return {
    key,
    label: cfg.label || key,
    presetId: preset.id,
    presets: presetsList,
    cols,
    rows,
    gap: cfg.gap || 7
  };
}

let activeScreen = detectScreenProfile();
let COLS = activeScreen.cols;
let ROWS = activeScreen.rows;
let GAP = activeScreen.gap;
const IC = window.KALU_ICONS;

const grid = document.getElementById('grid');
const itemsEl = document.getElementById('items');
const workspace = document.getElementById('workspace');
const floatingBar = document.getElementById('floatingBar');

let dropSlotEl = document.getElementById('dropSlot');
if (!dropSlotEl) {
  dropSlotEl = document.createElement('div');
  dropSlotEl.id = 'dropSlot';
  dropSlotEl.className = 'drop-slot';
  workspace.insertBefore(dropSlotEl, itemsEl);
}

const SYSTEM_UI_IDS = new Set(['kalu-profile', 'kalu-widget-picker']);

function isHeadlessOrSystemUiPkg(pkgOrItem) {
  if (!pkgOrItem) return false;
  // A Kalu Store SEMPRE tem ícone 1×1 na tela principal (mesmo se publicada com system_ui marcado por engano!)
  if (pkgOrItem.appId === 'kalu-store') return false;
  if (pkgOrItem.widgetsOnly || pkgOrItem.systemUi) return true;
  if (SYSTEM_UI_IDS.has(pkgOrItem.appId)) return true;
  return false;
}

// -------------------- TEMAS MUTÁVEIS (DARK / LIGHT / AUTO), CORES & WALLPAPER --------------------
const BG_PRESET_STYLES = {
  obsidian: '',
  oled:     'linear-gradient(180deg, #000000 0%, #030404 100%)',
  slate:    'radial-gradient(ellipse at 50% 35%, #232830 0%, #12151a 68%, #0b0d10 100%)',
  midnight: 'radial-gradient(ellipse at 50% 32%, #132238 0%, #09111e 68%, #05080f 100%)',
  emerald:  'radial-gradient(ellipse at 50% 34%, #132a22 0%, #091511 68%, #050a08 100%)',
  sand:     'radial-gradient(ellipse at 50% 36%, #f4efe6 0%, #e4dccf 68%, #d6ccbc 100%)'
};

function hexToRgbTriplet(hex) {
  let clean = String(hex || '#c9a66b').trim().replace('#', '');
  if (clean.length === 3) clean = clean.split('').map(c => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) clean = 'c9a66b';
  const n = parseInt(clean, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, hex: '#' + clean.toLowerCase() };
}

function lightenHex(hex, amount = 26) {
  const { r, g, b } = hexToRgbTriplet(hex);
  const clamp = v => Math.max(0, Math.min(255, Math.round(v)));
  const toH = v => clamp(v).toString(16).padStart(2, '0');
  return `#${toH(r + amount)}${toH(g + amount)}${toH(b + amount)}`;
}

function kaluGetResolvedTheme() {
  const sess = window.KaluStorage ? window.KaluStorage.getOrCreateSession() : null;
  const st = sess?.settings || {};
  const mode = st.themeMode || 'dark';
  const sysLight = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: light)').matches;
  const resolved = mode === 'auto' ? (sysLight ? 'light' : 'dark') : (mode === 'light' ? 'light' : 'dark');
  const rgb = hexToRgbTriplet(st.accentColor || '#c9a66b');
  return {
    mode,
    resolved,
    accent: rgb.hex,
    accentBright: lightenHex(rgb.hex, resolved === 'light' ? -14 : 26),
    rgbStr: `${rgb.r}, ${rgb.g}, ${rgb.b}`
  };
}
window.kaluGetResolvedTheme = kaluGetResolvedTheme;

function broadcastThemeToOpenApps() {
  const th = kaluGetResolvedTheme();
  document.querySelectorAll('.app-win-frame').forEach(fr => {
    try {
      fr.contentWindow?.postMessage({ type: 'KALU_HOST_EVENT', payload: { kind: 'theme-changed', theme: th } }, '*');
    } catch {}
  });
}

function applySystemVisualSettings() {
  const sess = window.KaluStorage ? window.KaluStorage.getOrCreateSession() : null;
  const st = sess?.settings || {};
  const th = kaluGetResolvedTheme();
  const root = document.documentElement;

  document.body.classList.toggle('theme-light', th.resolved === 'light');
  document.body.classList.toggle('no-noise', st.noise === false);
  document.body.classList.toggle('hide-app-names', !!st.hideAppNames);
  document.body.classList.toggle('is-large-screen', activeScreen.key !== 'mobile');

  root.style.setProperty('--gold', th.accent);
  root.style.setProperty('--gold-bright', th.accentBright);
  root.style.setProperty('--gold-rgb', th.rgbStr);

  const metaTc = document.getElementById('metaThemeColor');
  if (metaTc) metaTc.setAttribute('content', th.resolved === 'light' ? '#eceef2' : '#090b0a');

  const mediaKv = window.KaluStorage ? window.KaluStorage.getAppKVMap(SYSTEM_MEDIA_APP_ID) : {};
  const customWp = mediaKv?.wallpaperData || '';
  const bgPreset = st.bgPreset || 'obsidian';
  const wpEl = document.getElementById('wallpaperLayer');

  const hasCustomPhoto = bgPreset === 'custom' && !!customWp;
  const hasPresetBg = bgPreset !== 'obsidian' && bgPreset !== 'custom' && !!BG_PRESET_STYLES[bgPreset];
  const anyCustomBg = hasCustomPhoto || hasPresetBg;

  if (wpEl) {
    if (hasCustomPhoto) {
      wpEl.style.backgroundImage = `url("${customWp}")`;
      wpEl.style.setProperty('--wp-dim', ((st.bgDim ?? 36) / 100).toFixed(2));
      wpEl.style.filter = (st.bgBlur || 0) > 0 ? `blur(${st.bgBlur}px) scale(1.04)` : '';
    } else if (hasPresetBg) {
      wpEl.style.backgroundImage = BG_PRESET_STYLES[bgPreset];
      wpEl.style.setProperty('--wp-dim', '0');
      wpEl.style.filter = '';
    } else {
      wpEl.style.backgroundImage = '';
      wpEl.style.filter = '';
    }
  }

  // A marca d'água do camaleão some 100% quando há fundo customizado ou quando desativada!
  document.body.classList.toggle('has-custom-wallpaper', anyCustomBg);
  document.body.classList.toggle('no-watermark', anyCustomBg || st.showWatermark === false);

  broadcastThemeToOpenApps();
}

if (typeof window.matchMedia === 'function') {
  try {
    window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => applySystemVisualSettings());
  } catch {}
}
applySystemVisualSettings();

function haptic(pattern = 10) {
  const sess = window.KaluStorage ? window.KaluStorage.getOrCreateSession() : null;
  if (sess && sess.settings?.haptic === false) return;
  if (navigator.vibrate) {
    try { navigator.vibrate(pattern); } catch {}
  }
}
window.kaluHaptic = haptic;

// -------------------- CACHE DE ÍCONES 0MS + BADGES DE NOTIFICAÇÃO --------------------
const iconImgCache = new Map();
const appBadgesMap = new Map();

function preloadIconSrc(src) {
  if (!src || iconImgCache.has(src)) return;
  const img = new Image();
  img.decoding = 'sync';
  img.src = src;
  iconImgCache.set(src, img);
}

function getCachedIconImg(src) {
  preloadIconSrc(src);
  const img = document.createElement('img');
  img.src = src;
  img.alt = '';
  img.draggable = false;
  img.decoding = 'sync';
  return img;
}

let unit = 40;
let drag = null;
let resizeState = null;
let armedAction = null;
let armedTimer = null;
let activeMenuTargetId = null;
let pillOrigin = { x: window.innerWidth / 2, y: window.innerHeight - 20 };
let isClosingBar = false;
let isTransitioningPage = false;
let springTimer = null;

let storeCatalog = [];
let storeInstalledMap = new Map();

function formatCleanAppName(rawName, appId = '') {
  const pkg = appId ? storeInstalledMap.get(appId) : null;
  const manifestTitle = pkg?.manifest?.name ? String(pkg.manifest.name).trim() : '';
  const pkgTitle = pkg?.name ? String(pkg.name).trim() : '';
  const rawTitle = rawName ? String(rawName).trim() : '';
  const isSlug = s => !!s && /^[a-z0-9]+([-_][a-z0-9]+)+$/.test(s);

  let candidate = [manifestTitle, pkgTitle, rawTitle].find(s => s && !isSlug(s))
    || pkgTitle || manifestTitle || rawTitle || String(appId || '').trim();
  if (!candidate) return '';

  if (isSlug(candidate)) {
    const ACRONYMS = new Set(['rpd', 'crm', 'erp', 'ia', 'ai', 'os', 'ui', 'ux', 'id', 'ip', 'tv', 'qr', 'api', 'pdf', 'sql', 'pos', 'pwa']);
    candidate = candidate
      .replace(/[-_]v?\d+(\.\d+)*$/i, '')
      .split(/[-_]+/)
      .filter(Boolean)
      .map(w => {
        const low = w.toLowerCase();
        if (ACRONYMS.has(low) || (low.length <= 3 && !/[aeiou]/i.test(low))) return low.toUpperCase();
        return low.charAt(0).toUpperCase() + low.slice(1);
      })
      .join(' ');
  }
  return candidate;
}

function resolveBestIconSrc(it) {
  if (!it) return '';
  if (it.appId && window.KaluStorage) {
    const b64 = window.KaluStorage.getCachedIconDataUrl(it.appId);
    if (b64) return b64;
  }
  const pkg = it.appId ? storeInstalledMap.get(it.appId) : null;
  if (pkg?.iconDataUrl) return pkg.iconDataUrl;
  const candidate = pkg?.iconUrl || it.iconUrl || '';
  if (candidate === 'icons/icon_store.png') return '';
  return candidate;
}

const DEFAULT_STATE = {
  pages: [{
    id: 'page-1',
    items: []
  }],
  currentPageId: 'page-1',
  homePageId: 'page-1'
};

const saved = window.KaluStorage ? window.KaluStorage.loadWorkspace(DEFAULT_STATE, activeScreen.key) : DEFAULT_STATE;
let pages = saved.pages;
let homePageId = saved.homePageId || pages[0].id;
let currentPageId = pages.some(p => p.id === homePageId)
  ? homePageId
  : (pages.some(p => p.id === saved.currentPageId) ? saved.currentPageId : pages[0].id);

let items = (pages.find(p => p.id === currentPageId) || pages[0]).items;
let pageSwipe = null;

for (const p of pages) {
  for (const it of (p.items || [])) {
    if (it.type === 'folder' && Array.isArray(it.apps)) {
      it.apps.forEach(a => { const s = resolveBestIconSrc(a); if (s) preloadIconSrc(s); });
    } else if (it.type !== 'widget') {
      const s = resolveBestIconSrc(it);
      if (s) preloadIconSrc(s);
    }
  }
}

function currentPage() {
  return pages.find(p => p.id === currentPageId) || pages[0];
}

let cloudPushTimer = null;
let localUpdatedAt = saved.updatedAt || 0;

function persistAll(skipCloud = false) {
  const cp = currentPage();
  if (cp) cp.items = items;
  if (window.KaluStorage) {
    localUpdatedAt = window.KaluStorage.saveWorkspace({ pages, currentPageId, homePageId }, null, false, activeScreen.key);
  }
  if (!skipCloud && window.KaluSync?.pushCloudState) {
    clearTimeout(cloudPushTimer);
    cloudPushTimer = setTimeout(() => {
      window.KaluSync.pushCloudState({ pages, currentPageId, homePageId, updatedAt: localUpdatedAt }).catch(() => {});
    }, 1100);
  }
}

function findFirstFitInList(list, w, h, cols, rows) {
  for (let y = 0; y <= rows - h; y++) {
    for (let x = 0; x <= cols - w; x++) {
      const cand = { x, y, w, h };
      if (!list.some(it => cand.x < it.x + it.w && cand.x + cand.w > it.x && cand.y < it.y + it.h && cand.y + cand.h > it.y)) {
        return { x, y };
      }
    }
  }
  return null;
}

function reflowPagesWithOverflow(newCols, newRows) {
  const newPages = pages.map(p => ({ id: p.id, items: [] }));
  const overflowQueue = [];

  for (let pIdx = 0; pIdx < pages.length; pIdx++) {
    const srcItems = (pages[pIdx].items || []).slice().sort((a, b) => (a.y - b.y) || (a.x - b.x));
    const destList = newPages[pIdx].items;

    for (const rawIt of srcItems) {
      const it = { ...rawIt };
      if (it.type === 'folder') {
        it.w = Math.max(1, Math.min(newCols, Number(it.w || 1)));
        it.h = Math.max(1, Math.min(newRows, Number(it.h || 1)));
      } else if (it.type !== 'widget') {
        it.w = 1;
        it.h = 1;
      } else {
        it.w = Math.max(1, Math.min(newCols, Number(it.w || 2)));
        it.h = Math.max(1, Math.min(newRows, Number(it.h || 2)));
      }

      // Tenta manter na posição original se couber sem bater em ninguém
      const inBounds = it.x >= 0 && it.y >= 0 && (it.x + it.w <= newCols) && (it.y + it.h <= newRows);
      const collides = destList.some(o => it.x < o.x + o.w && it.x + it.w > o.x && it.y < o.y + o.h && it.y + it.h > o.y);
      if (inBounds && !collides) {
        destList.push(it);
      } else {
        const fit = findFirstFitInList(destList, it.w, it.h, newCols, newRows);
        if (fit) {
          it.x = fit.x;
          it.y = fit.y;
          destList.push(it);
        } else {
          overflowQueue.push(it);
        }
      }
    }
  }

  // Encaixa os excedentes nas páginas seguintes ou cria novas páginas automaticamente!
  for (const extraIt of overflowQueue) {
    let placed = false;
    for (const pg of newPages) {
      const fit = findFirstFitInList(pg.items, extraIt.w, extraIt.h, newCols, newRows);
      if (fit) {
        extraIt.x = fit.x;
        extraIt.y = fit.y;
        pg.items.push(extraIt);
        placed = true;
        break;
      }
    }
    if (!placed) {
      extraIt.x = 0;
      extraIt.y = 0;
      newPages.push({
        id: 'page-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        items: [extraIt]
      });
    }
  }

  if (newPages.length > MAX_PAGES) MAX_PAGES = newPages.length;
  pages = newPages;
  if (!pages.some(p => p.id === homePageId)) homePageId = pages[0].id;
  if (!pages.some(p => p.id === currentPageId)) currentPageId = pages[0].id;
  items = currentPage().items;
}

function clampItemsIntoCurrentGrid() {
  reflowPagesWithOverflow(COLS, ROWS);
}

function ensureEssentialIconsOnActiveScreen() {
  // Em telas novas limpas (ex: abriu pela 1ª vez no Notebook ou iPad 9), garante que a Kalu Store esteja presente p/ você adicionar apenas o que quiser!
  const storePkg = storeInstalledMap.get('kalu-store');
  if (storePkg) {
    placeAppIconOnWorkspace(storePkg);
  } else {
    for (const pkg of storeInstalledMap.values()) {
      if (pkg.isNative && !isHeadlessOrSystemUiPkg(pkg) && activeScreen.key === 'mobile') {
        placeAppIconOnWorkspace(pkg);
      }
    }
  }
}

function cleanupEmptyPages() {
  const cp = currentPage();
  if (cp) cp.items = items;

  if (pages.length <= 1) {
    if (!pages.some(p => p.id === homePageId)) homePageId = pages[0].id;
    return false;
  }

  const prevIdx = Math.max(0, pages.findIndex(p => p.id === currentPageId));
  const nonEmpty = pages.filter(p => Array.isArray(p.items) && p.items.length > 0);
  const nextPages = nonEmpty.length > 0 ? nonEmpty : [pages[0]];

  if (nextPages.length === pages.length) return false;
  pages = nextPages;

  if (!pages.some(p => p.id === homePageId)) homePageId = pages[0].id;
  if (!pages.some(p => p.id === currentPageId)) {
    const fallbackIdx = Math.max(0, Math.min(prevIdx - 1, pages.length - 1));
    currentPageId = pages[fallbackIdx].id;
  }

  items = (pages.find(p => p.id === currentPageId) || pages[0]).items;
  persistAll();
  return true;
}

function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 1600);
}
window.kaluToast = toast;

// -------------------- GUARDIÃO DO BOTÃO VOLTAR DO ANDROID (POPSTATE) --------------------
let historyGuardArmed = false;

function hasAnyKaluLayerOpen() {
  return !!(
    document.getElementById('folderOverlay')?.classList.contains('open') ||
    document.getElementById('recentsOverlay')?.classList.contains('open') ||
    runningAppId ||
    floatingBar.classList.contains('open') ||
    resizeState
  );
}

function syncBackGuardState() {
  if (hasAnyKaluLayerOpen() && !historyGuardArmed) {
    try {
      history.pushState({ kaluLayer: true }, '');
      historyGuardArmed = true;
    } catch {}
  }
}

window.addEventListener('popstate', () => {
  historyGuardArmed = false;
  if (document.getElementById('folderOverlay')?.classList.contains('open')) {
    closeFolderModal();
    syncBackGuardState();
    return;
  }
  if (document.getElementById('recentsOverlay')?.classList.contains('open')) {
    closeRecentsCarousel();
    syncBackGuardState();
    return;
  }
  if (floatingBar.classList.contains('open')) {
    hideFloatingBar(false);
    syncBackGuardState();
    return;
  }
  if (runningAppId) {
    haptic(8);
    closeInstalledApp();
    syncBackGuardState();
    return;
  }
  if (resizeState) {
    exitResizeMode();
    return;
  }
  const homeIdx = pages.findIndex(p => p.id === homePageId);
  const curIdx = pages.findIndex(p => p.id === currentPageId);
  if (homeIdx >= 0 && curIdx !== homeIdx) {
    try { history.pushState({ kaluHome: true }, ''); } catch {}
    goToPage(homeIdx);
  }
});

// -------------------- CARROSSEL FÍSICO 1:1 + MOLINHA ELÁSTICA --------------------
function updateSwipeVisual(dx, idx) {
  const count = pages.length;
  const wr = workspace.getBoundingClientRect();
  const width = Math.max(200, wr.width);
  const blockedLeft = dx > 0 && idx === 0;
  const blockedRight = dx < 0 && idx === count - 1;

  if (blockedLeft || blockedRight) {
    itemsEl.classList.remove('swiping');
    itemsEl.style.transform = '';
    itemsEl.style.opacity = '';
    setWorkspaceElastic(dampOverscroll(dx * 0.45, 24, 70));
    return { blocked: true };
  }

  setWorkspaceElastic(0);
  itemsEl.classList.add('swiping');
  const clampedDx = Math.max(-width * 0.92, Math.min(width * 0.92, dx));
  const progress = Math.min(1, Math.abs(clampedDx) / width);
  itemsEl.style.transform = `translateX(${clampedDx.toFixed(1)}px)`;
  itemsEl.style.opacity = String(Math.max(0.35, 1 - progress * 0.55).toFixed(3));

  const wrap = document.getElementById('pageIndicatorWrap');
  const bar = document.getElementById('pageIndicator');
  if (wrap && bar && count > 1) {
    wrap.classList.add('live-swipe');
    const stepPct = 100 / count;
    const basePct = idx * stepPct;
    const deltaPct = (-clampedDx / width) * stepPct;
    const nextPct = Math.max(0, Math.min(100 - stepPct, basePct + deltaPct));
    bar.style.setProperty('--page-progress', `${nextPct.toFixed(2)}%`);
  }
  return { blocked: false };
}

function finishSwipeVisual(dx, dtMs, idx) {
  const wrap = document.getElementById('pageIndicatorWrap');
  if (wrap) wrap.classList.remove('live-swipe');

  releaseWorkspaceElastic();
  itemsEl.classList.remove('swiping');

  const wr = workspace.getBoundingClientRect();
  const width = Math.max(200, wr.width);
  const velocity = Math.abs(dx) / Math.max(16, dtMs);
  const shouldSwitch = Math.abs(dx) > width * 0.22 || (Math.abs(dx) > 36 && velocity > 0.38);

  if (shouldSwitch && dx < 0 && idx < pages.length - 1) {
    itemsEl.style.transform = '';
    itemsEl.style.opacity = '';
    goToPage(idx + 1);
    return true;
  }
  if (shouldSwitch && dx > 0 && idx > 0) {
    itemsEl.style.transform = '';
    itemsEl.style.opacity = '';
    goToPage(idx - 1);
    return true;
  }

  itemsEl.style.transform = 'translateX(0px)';
  itemsEl.style.opacity = '1';
  renderPageIndicator();
  setTimeout(() => {
    if (!itemsEl.classList.contains('swiping')) {
      itemsEl.style.transform = '';
      itemsEl.style.opacity = '';
    }
  }, 290);
  return false;
}

function setWorkspaceElastic(px) {
  clearTimeout(springTimer);
  workspace.classList.remove('spring-back');
  workspace.style.transform = px === 0 ? '' : `translateX(${px.toFixed(1)}px)`;
}

function releaseWorkspaceElastic() {
  if (!workspace.style.transform) return;
  workspace.classList.add('spring-back');
  workspace.style.transform = 'translateX(0px)';
  clearTimeout(springTimer);
  springTimer = setTimeout(() => {
    workspace.classList.remove('spring-back');
    workspace.style.transform = '';
  }, 380);
}

function showDropSlot(x, y, w, h) {
  const d = dims({ x, y, w, h });
  dropSlotEl.style.left = d.left + 'px';
  dropSlotEl.style.top = d.top + 'px';
  dropSlotEl.style.width = d.width + 'px';
  dropSlotEl.style.height = d.height + 'px';
  dropSlotEl.classList.add('visible');
}

function hideDropSlot() {
  dropSlotEl.classList.remove('visible');
}

// -------------------- GRADE 5×9 --------------------
function measure() {
  const nextScreen = detectScreenProfile();
  const keyChanged = nextScreen.key !== activeScreen.key;
  const dimsChanged = nextScreen.cols !== COLS || nextScreen.rows !== ROWS || nextScreen.gap !== GAP;

  document.body.classList.toggle('is-large-screen', nextScreen.key !== 'mobile');
  if (keyChanged) {
    // Salva a mesa atual antes de chavear para a mesa independente do novo formato de tela!
    if (window.KaluStorage) {
      window.KaluStorage.saveWorkspace({ pages, currentPageId, homePageId }, null, true, activeScreen.key);
    }
    activeScreen = nextScreen;
    COLS = activeScreen.cols;
    ROWS = activeScreen.rows;
    GAP = activeScreen.gap;
    const loaded = window.KaluStorage ? window.KaluStorage.loadWorkspace(DEFAULT_STATE, activeScreen.key) : DEFAULT_STATE;
    pages = loaded.pages;
    homePageId = loaded.homePageId || pages[0].id;
    currentPageId = pages.some(p => p.id === homePageId) ? homePageId : pages[0].id;
    items = currentPage().items;
    makeGrid();
    ensureEssentialIconsOnActiveScreen();
    renderPageIndicator();
  } else if (dimsChanged) {
    // Ex: iPad girou entre horizontal (8×6) e vertical (6×8)
    activeScreen = nextScreen;
    COLS = activeScreen.cols;
    ROWS = activeScreen.rows;
    GAP = activeScreen.gap;
    clampItemsIntoCurrentGrid();
    makeGrid();
  }

  const mainEl = document.querySelector('main');
  const st = getComputedStyle(mainEl);
  const padX = parseFloat(st.paddingLeft) + parseFloat(st.paddingRight);
  const padY = parseFloat(st.paddingTop) + parseFloat(st.paddingBottom);
  const availW = Math.max(180, window.innerWidth - padX);
  const availH = Math.max(180, mainEl.clientHeight - padY);

  unit = Math.max(12, Math.min(
    (availW - GAP * (COLS - 1)) / COLS,
    (availH - GAP * (ROWS - 1)) / ROWS
  ));

  const gridW = COLS * unit + GAP * (COLS - 1);
  const gridH = ROWS * unit + GAP * (ROWS - 1);
  workspace.style.width = gridW + 'px';
  workspace.style.height = gridH + 'px';
  document.documentElement.style.setProperty('--cols', String(COLS));
  document.documentElement.style.setProperty('--rows', String(ROWS));
  document.documentElement.style.setProperty('--unit', unit + 'px');
  document.documentElement.style.setProperty('--gap', GAP + 'px');
  grid.style.width = gridW + 'px';
  grid.style.height = gridH + 'px';
  render();
}

function makeGrid() {
  grid.innerHTML = '';
  for (let i = 0; i < COLS * ROWS; i++) {
    const c = document.createElement('div');
    c.className = 'cell';
    grid.append(c);
  }
}

function overlaps(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function firstFit(w, h, ignoreId = null) {
  for (let y = 0; y <= ROWS - h; y++) {
    for (let x = 0; x <= COLS - w; x++) {
      const cand = { x, y, w, h };
      if (!items.some(it => it.id !== ignoreId && overlaps(cand, it))) {
        return { x, y };
      }
    }
  }
  return null;
}

function dims(it) {
  return {
    left: it.x * (unit + GAP),
    top: it.y * (unit + GAP),
    width: it.w * unit + (it.w - 1) * GAP,
    height: it.h * unit + (it.h - 1) * GAP
  };
}

function applyBox(el, it) {
  const d = dims(it);
  el.style.left = d.left + 'px';
  el.style.top = d.top + 'px';
  el.style.width = d.width + 'px';
  el.style.height = d.height + 'px';
}

function getLiveItemRect(it) {
  const liveEl = itemsEl.querySelector(`[data-id="${it.id}"]`);
  if (liveEl) {
    const r = liveEl.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return r;
  }
  const wr = workspace.getBoundingClientRect();
  const d = dims(it);
  return {
    left: wr.left + d.left,
    top: wr.top + d.top,
    right: wr.left + d.left + d.width,
    bottom: wr.top + d.top + d.height,
    width: d.width,
    height: d.height
  };
}

// -------------------- RENDERIZAÇÃO IN-PLACE (ÍCONES 0MS + BADGES) --------------------
function render() {
  const existingMap = new Map();
  for (const child of [...itemsEl.children]) {
    if (child.dataset?.id) existingMap.set(child.dataset.id, child);
  }

  const keepIds = new Set();

  for (const it of items) {
    if (drag && drag.pageChanged && drag.it.id === it.id) continue;
    // Remove qualquer ícone acidental de módulo de sistema invisível
    if (it.type !== 'widget' && SYSTEM_UI_IDS.has(it.appId)) continue;

    keepIds.add(it.id);

    const isFolder = it.type === 'folder';
    const isApp = it.type !== 'widget' && !isFolder;
    if (isApp) {
      it.w = 1;
      it.h = 1;
    } else if (isFolder) {
      it.w = Math.max(1, Math.min(COLS, Number(it.w || 1)));
      it.h = Math.max(1, Math.min(ROWS, Number(it.h || 1)));
    }

    const isCompactFolder = isFolder && it.w === 1 && it.h === 1;
    const targetCls = 'item'
      + (isFolder ? (' is-folder ' + (isCompactFolder ? 'folder-1x1' : 'folder-open-card')) : (isApp ? ' app-free' : ' is-widget'))
      + (resizeState && resizeState.itemId === it.id ? ' resizing' : '')
      + (activeMenuTargetId === it.id ? ' menu-target' : '')
      + (drag && drag.it?.id === it.id && drag.activated ? ' dragging' : '');

    let el = existingMap.get(it.id);
    const isNew = !el;

    if (isNew) {
      el = document.createElement('div');
      el.dataset.id = it.id;
      el.addEventListener('contextmenu', e => e.preventDefault());
      el.addEventListener('pointerdown', e => {
        const currentIt = items.find(x => x.id === it.id) || it;
        startPress(e, currentIt, el);
      });
    }

    const resolvedType = isFolder ? 'folder' : (isApp ? 'app' : 'widget');
    if (el.dataset.itemType !== resolvedType) {
      el.innerHTML = '';
      delete el.dataset.folderSig;
      delete el.dataset.iconSrc;
      delete el.dataset.widgetId;
      delete el.dataset.appid;
      el.dataset.itemType = resolvedType;
    }
    if (el.className !== targetCls) el.className = targetCls;
    el.dataset.w = String(it.w);
    el.dataset.h = String(it.h);
    if (it.appId) el.dataset.appid = it.appId;

    if (it.type === 'widget') {
      el.dataset.widgetId = it.widgetId || '';
      window.renderWidgetContent(el, it);
    } else if (isFolder) {
      renderFolderItemDom(el, it);
    } else {
      const iconSrc = resolveBestIconSrc(it);
      let icoSpan = el.querySelector('.ico');
      if (el.dataset.iconSrc !== iconSrc || !icoSpan) {
        el.dataset.iconSrc = iconSrc;
        if (!icoSpan) {
          icoSpan = document.createElement('span');
          icoSpan.className = 'ico';
          el.prepend(icoSpan);
        } else {
          icoSpan.innerHTML = '';
        }
        if (iconSrc) icoSpan.append(getCachedIconImg(iconSrc));
        else icoSpan.innerHTML = (it.appId === 'kalu-store' ? IC.store : IC.defaultApp);
      }

      const badgeVal = it.appId ? appBadgesMap.get(it.appId) : '';
      let badgeEl = icoSpan.querySelector('.app-badge');
      if (badgeVal) {
        if (!badgeEl) {
          badgeEl = document.createElement('span');
          badgeEl.className = 'app-badge';
          icoSpan.append(badgeEl);
        }
        if (badgeEl.textContent !== String(badgeVal)) badgeEl.textContent = String(badgeVal);
      } else if (badgeEl) {
        badgeEl.remove();
      }

      let nameSpan = el.querySelector('.name');
      if (!nameSpan) {
        nameSpan = document.createElement('span');
        nameSpan.className = 'name';
        el.append(nameSpan);
      }
      const nextName = formatCleanAppName(it.name, it.appId);
      if (nameSpan.textContent !== nextName) nameSpan.textContent = nextName;
    }

    if (!(drag && drag.it?.id === it.id && drag.moved)) {
      applyBox(el, it);
    }

    if (!resizeState || resizeState.itemId !== it.id) {
      el.querySelectorAll('.resize-frame, .resize-handle').forEach(n => n.remove());
    }

    if (isNew) itemsEl.append(el);
  }

  for (const [oldId, oldNode] of existingMap.entries()) {
    if (!keepIds.has(oldId)) oldNode.remove();
  }

  if (resizeState) {
    mountResizeHandles(resizeState.itemId);
  }
}

function refreshWidgetsForAppInPlace(appId) {
  for (const it of items) {
    if (it.type !== 'widget') continue;
    const def = window.getWidgetDefinition?.(it.widgetId);
    if (!appId || def?.appId === appId) {
      const el = itemsEl.querySelector(`[data-id="${it.id}"]`);
      if (el) window.renderWidgetContent(el, it);
    }
  }
}

function isProtectedApp(appId) {
  if (!appId) return false;
  if (appId === 'kalu-store' || SYSTEM_UI_IDS.has(appId)) return true;
  if (window.getSystemApp?.(appId)?.system) return true;
  return false;
}

async function purgeAppEverywhere(appId, allowStorePurgeFromRemote = false) {
  if (!appId) return false;
  if (!allowStorePurgeFromRemote && isProtectedApp(appId)) return false;

  if (liveWindows.has(appId)) {
    destroyAppWindow(appId);
  }

  const appWidgetIds = new Set(
    (window.WIDGET_DEFINITIONS || [])
      .filter(w => w.appId === appId)
      .map(w => w.widgetId)
  );

  window.unregisterPackageWidgets?.(appId);
  await window.KaluStorage?.removeAppPackage(appId).catch(() => {});
  storeInstalledMap.delete(appId);
  appBadgesMap.delete(appId);

  let removedFromGrid = false;
  for (const p of pages) {
    const before = (p.items || []).length;
    const nextList = [];
    for (const it of (p.items || [])) {
      if (it.type === 'app' && it.appId === appId) { removedFromGrid = true; continue; }
      if (it.type === 'widget' && (it.appId === appId || appWidgetIds.has(it.widgetId))) { removedFromGrid = true; continue; }
      if (it.type === 'folder' && Array.isArray(it.apps)) {
        const filtered = it.apps.filter(a => a.appId !== appId);
        if (filtered.length !== it.apps.length) removedFromGrid = true;
        if (filtered.length === 0) continue;
        if (filtered.length === 1) {
          const last = filtered[0];
          nextList.push({
            id: 'app-' + last.appId + '-' + Date.now(),
            type: 'app',
            appId: last.appId,
            name: formatCleanAppName(last.name, last.appId),
            iconUrl: last.iconUrl || '',
            w: 1, h: 1, x: it.x, y: it.y
          });
          continue;
        }
        it.apps = filtered;
      }
      nextList.push(it);
    }
    p.items = nextList;
    if (p.items.length !== before) removedFromGrid = true;
  }

  items = currentPage().items;
  if (resizeState && !items.some(x => x.id === resizeState.itemId)) {
    resizeState = null;
    workspace.classList.remove('drag-active');
  }
  cleanupEmptyPages();
  persistAll();
  render();
  renderPageIndicator();
  return removedFromGrid;
}

// -------------------- ÍCONES FLUTUANTES PUROS (PERFIL · HOME · WIDGETS) --------------------
function hideFloatingBar(instant = false) {
  armedAction = null;
  activeMenuTargetId = null;
  clearTimeout(armedTimer);
  document.body.classList.remove('float-menu-open', 'item-menu-open');
  itemsEl.querySelectorAll('.item.menu-target').forEach(n => n.classList.remove('menu-target'));

  if (!floatingBar.classList.contains('open') && !floatingBar.classList.contains('sucking')) {
    return;
  }

  if (instant) {
    isClosingBar = false;
    floatingBar.classList.remove('open', 'sucking', 're-render');
    floatingBar.innerHTML = '';
    return;
  }

  if (isClosingBar) return;
  isClosingBar = true;

  const barRect = floatingBar.getBoundingClientRect();
  const dx = pillOrigin.x - (barRect.left + barRect.width / 2);
  const dy = pillOrigin.y - (barRect.top + barRect.height / 2);
  floatingBar.style.setProperty('--suck-x', `${dx.toFixed(1)}px`);
  floatingBar.style.setProperty('--suck-y', `${dy.toFixed(1)}px`);

  floatingBar.classList.remove('open', 're-render');
  floatingBar.classList.add('sucking');

  setTimeout(() => {
    floatingBar.classList.remove('sucking');
    floatingBar.innerHTML = '';
    isClosingBar = false;
  }, 195);
}

function setArmed(key, rerenderFn) {
  armedAction = key;
  clearTimeout(armedTimer);
  if (typeof rerenderFn === 'function') rerenderFn(true);
  armedTimer = setTimeout(() => {
    armedAction = null;
    if (floatingBar.classList.contains('open') && typeof rerenderFn === 'function') {
      rerenderFn(true);
    }
  }, 2800);
}

function clearArmed(rerenderFn) {
  armedAction = null;
  clearTimeout(armedTimer);
  if (typeof rerenderFn === 'function') rerenderFn(true);
}

function showFloatingButtons(buttonsHtml, originRect, skipEjectAnim = false, isBottomBar = false, isItemMenu = false) {
  isClosingBar = false;
  floatingBar.classList.remove('sucking');
  if (!isItemMenu) activeMenuTargetId = null;
  document.body.classList.add('float-menu-open');
  document.body.classList.toggle('item-menu-open', !!isItemMenu);
  syncBackGuardState();

  pillOrigin = {
    x: originRect.left + originRect.width / 2,
    y: originRect.top + originRect.height / 2
  };

  floatingBar.innerHTML = buttonsHtml;
  floatingBar.classList.toggle('re-render', !!skipEjectAnim);
  floatingBar.classList.add('open');

  const barW = floatingBar.offsetWidth || 120;
  const barH = floatingBar.offsetHeight || 36;
  const pad = 12;
  const bottomSafe = isBottomBar ? pad : 38;
  const left = Math.max(pad, Math.min(window.innerWidth - barW - pad, pillOrigin.x - barW / 2));

  let top = originRect.top - barH - 14;
  if (top < pad + 6) {
    const belowTop = originRect.bottom + 14;
    if (belowTop + barH <= window.innerHeight - bottomSafe) {
      top = belowTop;
    } else {
      top = Math.max(pad + 10, originRect.top + 18);
    }
  }
  top = Math.max(pad, Math.min(window.innerHeight - barH - bottomSafe, top));

  floatingBar.style.left = left + 'px';
  floatingBar.style.top = top + 'px';
  floatingBar.style.setProperty('--spawn-x', `${(pillOrigin.x - (left + barW / 2)).toFixed(1)}px`);
  floatingBar.style.setProperty('--spawn-y', `${(pillOrigin.y - (top + barH / 2)).toFixed(1)}px`);

  const btns = [...floatingBar.querySelectorAll('.float-icon')];
  btns.forEach((b, i) => b.style.setProperty('--i', String(i)));
}

function renderPageFloatingIcons(skipAnim = false) {
  const ind = document.getElementById('pageIndicator');
  const rect = ind
    ? ind.getBoundingClientRect()
    : { left: window.innerWidth / 2 - 36, top: window.innerHeight - 24, width: 72, height: 4 };

  const isHome = homePageId === currentPageId;
  const sess = window.KaluStorage ? window.KaluStorage.getOrCreateSession() : { isAnonymous: true };
  const isVerified = !sess.isAnonymous;

  const hasRecents = activeScreen.key === 'mobile' && getRegularLiveAppsList().length > 0;
  const html = `
    <button type="button" class="float-icon ${isVerified ? 'is-home' : ''}" data-act="open-profile" aria-label="Perfil e Sistema">${IC.profile}</button>
    <button type="button" class="float-icon ${isHome ? 'is-home' : ''}" data-act="set-home" aria-label="Definir Home">${IC.setHome}</button>
    <button type="button" class="float-icon" data-act="add-widget" aria-label="Gaveta de Widgets">${IC.addWidget}</button>
    ${hasRecents ? `<button type="button" class="float-icon" data-act="open-recents" aria-label="Apps Abertos">${IC.recents}</button>` : ''}
  `;

  showFloatingButtons(html, rect, skipAnim, true, false);

  // Tanto o Perfil quanto a Gaveta de Widgets abrem como Módulos de Sistema do Supabase!
  floatingBar.querySelector('[data-act="open-profile"]').onclick = () => {
    hideFloatingBar(true);
    haptic(8);
    openInstalledApp('kalu-profile');
  };

  floatingBar.querySelector('[data-act="set-home"]').onclick = () => {
    homePageId = currentPageId;
    haptic(10);
    persistAll();
    hideFloatingBar();
  };

  floatingBar.querySelector('[data-act="add-widget"]').onclick = () => {
    hideFloatingBar(true);
    haptic(8);
    openInstalledApp('kalu-widget-picker');
  };

  const recBtn = floatingBar.querySelector('[data-act="open-recents"]');
  if (recBtn) {
    recBtn.onclick = () => {
      hideFloatingBar(true);
      haptic(8);
      openRecentsCarousel();
    };
  }
}

function renderItemFloatingIcons(it, skipAnim = false) {
  const liveItem = items.find(x => x.id === it.id);
  if (!liveItem) {
    hideFloatingBar(true);
    return;
  }

  if (liveItem.type !== 'widget' && isProtectedApp(liveItem.appId)) {
    return;
  }

  const confirmKey = 'remove-item-' + liveItem.id;
  const confirmRem = armedAction === confirmKey;
  const isFolder = liveItem.type === 'folder';

  const html = confirmRem
    ? `
      <button type="button" class="float-icon confirm-yes" data-act="confirm-remove" aria-label="Confirmar">${IC.check}</button>
      <button type="button" class="float-icon danger" data-act="cancel-remove" aria-label="Cancelar">${IC.close}</button>
    `
    : `
      <button type="button" class="float-icon danger" data-act="arm-remove" aria-label="${isFolder ? 'Desfazer pasta' : 'Excluir'}">${IC.trash}</button>
    `;

  activeMenuTargetId = liveItem.id;
  itemsEl.querySelectorAll('.item.menu-target').forEach(n => n.classList.remove('menu-target'));
  const targetNode = itemsEl.querySelector(`[data-id="${liveItem.id}"]`);
  if (targetNode) targetNode.classList.add('menu-target');

  const liveRect = getLiveItemRect(liveItem);
  showFloatingButtons(html, liveRect, skipAnim, false, true);

  if (confirmRem) {
    floatingBar.querySelector('[data-act="confirm-remove"]').onclick = async () => {
      if (resizeState?.itemId === liveItem.id) {
        resizeState = null;
      }
      workspace.classList.remove('drag-active');

      if (liveItem.type === 'folder') {
        dissolveFolderOnHome(liveItem.id);
      } else if (liveItem.type === 'widget') {
        items = items.filter(x => x.id !== liveItem.id);
        const cp = currentPage();
        if (cp) cp.items = items;
        persistAll();
        cleanupEmptyPages();
        render();
        renderPageIndicator();
      } else if (liveItem.appId) {
        await purgeAppEverywhere(liveItem.appId, false);
      }

      haptic(12);
      hideFloatingBar(true);
    };
    floatingBar.querySelector('[data-act="cancel-remove"]').onclick = () => {
      clearArmed(s => renderItemFloatingIcons(liveItem, s));
    };
    return;
  }

  const szBtn = floatingBar.querySelector('[data-act="toggle-folder-size"]');
  if (szBtn) {
    szBtn.onclick = () => {
      haptic(10);
      toggleFolderSize(liveItem.id);
      hideFloatingBar(true);
    };
  }

  floatingBar.querySelector('[data-act="arm-remove"]').onclick = () => {
    haptic(8);
    setArmed(confirmKey, s => renderItemFloatingIcons(liveItem, s));
  };
}

// -------------------- ADICIONAR WIDGET NA HOME (CHAMADO PELO APP kalu-widget-picker VIA BRIDGE) --------------------
function placeWidgetFromPicker(widgetId, preferredSizeStr = null) {
  const def = window.getWidgetDefinition(widgetId);
  if (!def) {
    toast('Widget não encontrado');
    return false;
  }
  if (window.isWidgetAllowedOnScreen && !window.isWidgetAllowedOnScreen(def, activeScreen.key)) {
    toast(`Travado p/ ${activeScreen.label}`);
    return false;
  }
  const lim = window.getWidgetSizeLimits
    ? window.getWidgetSizeLimits(def, activeScreen.key, COLS, ROWS)
    : { minW: 2, minH: 1, maxW: COLS, maxH: ROWS };

  const chosenKey = preferredSizeStr || def.defaultSize || '2x2';
  const rawSz = window.parseSizeKey(chosenKey);
  const sz = {
    w: Math.max(lim.minW, Math.min(lim.maxW, rawSz.w)),
    h: Math.max(lim.minH, Math.min(lim.maxH, rawSz.h))
  };
  let pos = firstFit(sz.w, sz.h);
  let finalW = sz.w, finalH = sz.h;

  if (!pos) {
    pos = firstFit(lim.minW, lim.minH);
    finalW = lim.minW;
    finalH = lim.minH;
  }
  if (!pos) {
    toast('Sem espaço nesta página');
    return false;
  }

  const newItem = {
    id: 'w-' + Date.now(),
    type: 'widget',
    widgetId: def.widgetId,
    appId: def.appId || '',
    w: finalW,
    h: finalH,
    x: pos.x,
    y: pos.y
  };
  items.push(newItem);
  haptic(10);
  persistAll();
  closeInstalledApp();
  enterResizeMode(newItem.id);
  renderItemFloatingIcons(newItem, false);
  return true;
}

// -------------------- BACKUP RESTORE (.JSON INPUT) --------------------
let pendingImportResolve = null;

async function applyImportedBackupObject(parsed) {
  if (!parsed?.workspace?.pages && !parsed?.workspaces) {
    throw new Error('Arquivo de backup inválido');
  }
  const wsMap = parsed.workspaces && typeof parsed.workspaces === 'object'
    ? parsed.workspaces
    : { [activeScreen.key]: parsed.workspace };
  const target = wsMap[activeScreen.key] || parsed.workspace || { pages: [{ id: 'page-1', items: [] }], currentPageId: 'page-1', homePageId: 'page-1' };
  pages = Array.isArray(target.pages) && target.pages.length ? target.pages : [{ id: 'page-1', items: [] }];
  homePageId = target.homePageId || pages[0].id;
  currentPageId = pages.some(p => p.id === target.currentPageId) ? target.currentPageId : pages[0].id;
  items = currentPage().items;
  window.KaluStorage.saveWorkspace({ workspaces: wsMap, pages, currentPageId, homePageId }, Date.now(), true, activeScreen.key);
  if (parsed.appStates && typeof parsed.appStates === 'object') {
    window.KaluStorage.saveAllAppStates(parsed.appStates, true);
  }
  cleanupEmptyPages();
  persistAll(true);
  await window.KaluSync.pushCloudState({ pages, currentPageId, homePageId, updatedAt: Date.now() }, true);
  render();
  renderPageIndicator();
  haptic([14, 24, 14]);
  toast('Backup restaurado!');
  return true;
}

document.getElementById('kaluBackupInput')?.addEventListener('change', async e => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) {
    if (pendingImportResolve) { pendingImportResolve(false); pendingImportResolve = null; }
    return;
  }
  try {
    const parsed = JSON.parse(await file.text());
    await applyImportedBackupObject(parsed);
    if (pendingImportResolve) { pendingImportResolve(true); pendingImportResolve = null; }
  } catch (err) {
    toast('Arquivo de backup inválido');
    if (pendingImportResolve) { pendingImportResolve(false); pendingImportResolve = null; }
  }
});

// -------------------- REDIMENSIONAMENTO AUTOMÁTICO AO VIVO POR ALÇAS --------------------
function enterResizeMode(itemId) {
  try { document.activeElement?.blur?.(); } catch {}
  resizeState = { itemId, activeHandle: null };
  workspace.classList.add('drag-active');
  syncBackGuardState();
  render();
}

function exitResizeMode() {
  if (!resizeState) {
    workspace.classList.remove('drag-active');
    return;
  }
  resizeState = null;
  workspace.classList.remove('drag-active');
  persistAll();
  render();
}

function clearElasticVars(el) {
  if (!el) return;
  el.classList.remove('pulling-handle', 'at-limit');
  el.style.removeProperty('--over-n');
  el.style.removeProperty('--over-s');
  el.style.removeProperty('--over-e');
  el.style.removeProperty('--over-w');
}

function mountResizeHandles(itemId) {
  const el = itemsEl.querySelector(`[data-id="${itemId}"]`);
  const it = items.find(x => x.id === itemId);
  if (!el || !it) return;

  if (!el.querySelector('.resize-frame')) {
    const frame = document.createElement('div');
    frame.className = 'resize-frame';
    el.append(frame);
  }

  const handles = [
    { dir: 'n', cls: 'h-n' },
    { dir: 's', cls: 'h-s' },
    { dir: 'w', cls: 'h-w' },
    { dir: 'e', cls: 'h-e' }
  ];

  for (const h of handles) {
    if (el.querySelector(`.resize-handle.${h.cls}`)) continue;
    const hb = document.createElement('div');
    hb.className = `resize-handle ${h.cls}`;
    hb.dataset.dir = h.dir;
    hb.addEventListener('pointerdown', e => {
      e.stopPropagation();
      e.preventDefault();
      hb.setPointerCapture?.(e.pointerId);
      el.classList.add('pulling-handle');
      resizeState.activeHandle = {
        dir: h.dir,
        el,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        orig: { x: it.x, y: it.y, w: it.w, h: it.h }
      };
    });
    el.append(hb);
  }
}

function dampOverscroll(rawPx, maxPx = 9, decay = 36) {
  const sign = rawPx >= 0 ? 1 : -1;
  return sign * maxPx * (1 - Math.exp(-Math.abs(rawPx) / decay));
}

function handleResizeMove(e) {
  const ah = resizeState?.activeHandle;
  if (!ah || e.pointerId !== ah.pointerId) return;
  const it = items.find(x => x.id === resizeState.itemId);
  const el = ah.el;
  if (!it || !el) return;

  let minW = 1, minH = 1, maxW = COLS, maxH = ROWS;
  if (it.type !== 'folder') {
    const def = window.getWidgetDefinition(it.widgetId);
    const lim = window.getWidgetSizeLimits
      ? window.getWidgetSizeLimits(def, activeScreen.key, COLS, ROWS)
      : { ...window.getWidgetMinSize(def), maxW: COLS, maxH: ROWS };
    minW = lim.minW; minH = lim.minH; maxW = lim.maxW; maxH = lim.maxH;
  }
  const step = unit + GAP;
  const dxPx = e.clientX - ah.startX;
  const dyPx = e.clientY - ah.startY;
  const dxCells = Math.round(dxPx / step);
  const dyCells = Math.round(dyPx / step);

  let targetX = ah.orig.x;
  let targetY = ah.orig.y;
  let targetW = ah.orig.w;
  let targetH = ah.orig.h;

  if (ah.dir === 'e') {
    const rawW = ah.orig.w + dxCells;
    const clampedW = Math.max(minW, Math.min(maxW, COLS - ah.orig.x, rawW));
    let bestW = ah.orig.w;
    const stepDir = clampedW >= ah.orig.w ? 1 : -1;
    for (let w = ah.orig.w; stepDir > 0 ? w <= clampedW : w >= clampedW; w += stepDir) {
      const cand = { x: ah.orig.x, y: ah.orig.y, w, h: ah.orig.h };
      if (!items.some(o => o.id !== it.id && overlaps(cand, o))) bestW = w;
      else break;
    }
    targetW = bestW;
    const residual = dxPx - ((targetW - ah.orig.w) * step);
    const atLim = (rawW !== targetW) || (Math.abs(residual) > step * 0.45 && (targetW === minW || targetW === COLS - ah.orig.x));
    el.classList.toggle('at-limit', atLim);
    el.style.setProperty('--over-e', atLim ? `${dampOverscroll(residual).toFixed(1)}px` : '0px');
  } else if (ah.dir === 'w') {
    const rightEdge = ah.orig.x + ah.orig.w;
    const rawW = ah.orig.w - dxCells;
    const clampedW = Math.max(minW, Math.min(maxW, rightEdge, rawW));
    let bestW = ah.orig.w;
    const stepDir = clampedW >= ah.orig.w ? 1 : -1;
    for (let w = ah.orig.w; stepDir > 0 ? w <= clampedW : w >= clampedW; w += stepDir) {
      const cand = { x: rightEdge - w, y: ah.orig.y, w, h: ah.orig.h };
      if (!items.some(o => o.id !== it.id && overlaps(cand, o))) bestW = w;
      else break;
    }
    targetW = bestW;
    targetX = rightEdge - bestW;
    const residual = dxPx - ((ah.orig.w - targetW) * step);
    const atLim = (rawW !== targetW) || (Math.abs(residual) > step * 0.45 && (targetW === minW || targetX === 0));
    el.classList.toggle('at-limit', atLim);
    el.style.setProperty('--over-w', atLim ? `${dampOverscroll(residual).toFixed(1)}px` : '0px');
  } else if (ah.dir === 's') {
    const rawH = ah.orig.h + dyCells;
    const clampedH = Math.max(minH, Math.min(maxH, ROWS - ah.orig.y, rawH));
    let bestH = ah.orig.h;
    const stepDir = clampedH >= ah.orig.h ? 1 : -1;
    for (let h = ah.orig.h; stepDir > 0 ? h <= clampedH : h >= clampedH; h += stepDir) {
      const cand = { x: ah.orig.x, y: ah.orig.y, w: ah.orig.w, h };
      if (!items.some(o => o.id !== it.id && overlaps(cand, o))) bestH = h;
      else break;
    }
    targetH = bestH;
    const residual = dyPx - ((targetH - ah.orig.h) * step);
    const atLim = (rawH !== targetH) || (Math.abs(residual) > step * 0.45 && (targetH === minH || targetH === ROWS - ah.orig.y));
    el.classList.toggle('at-limit', atLim);
    el.style.setProperty('--over-s', atLim ? `${dampOverscroll(residual).toFixed(1)}px` : '0px');
  } else if (ah.dir === 'n') {
    const bottomEdge = ah.orig.y + ah.orig.h;
    const rawH = ah.orig.h - dyCells;
    const clampedH = Math.max(minH, Math.min(maxH, bottomEdge, rawH));
    let bestH = ah.orig.h;
    const stepDir = clampedH >= ah.orig.h ? 1 : -1;
    for (let h = ah.orig.h; stepDir > 0 ? h <= clampedH : h >= clampedH; h += stepDir) {
      const cand = { x: ah.orig.x, y: bottomEdge - h, w: ah.orig.w, h };
      if (!items.some(o => o.id !== it.id && overlaps(cand, o))) bestH = h;
      else break;
    }
    targetH = bestH;
    targetY = bottomEdge - bestH;
    const residual = dyPx - ((ah.orig.h - targetH) * step);
    const atLim = (rawH !== targetH) || (Math.abs(residual) > step * 0.45 && (targetH === minH || targetY === 0));
    el.classList.toggle('at-limit', atLim);
    el.style.setProperty('--over-n', atLim ? `${dampOverscroll(residual).toFixed(1)}px` : '0px');
  }

  if (targetX !== it.x || targetY !== it.y || targetW !== it.w || targetH !== it.h) {
    it.x = targetX;
    it.y = targetY;
    it.w = targetW;
    it.h = targetH;
    el.dataset.w = String(it.w);
    el.dataset.h = String(it.h);
    haptic(7);
    applyBox(el, it);
    if (it.type === 'folder') {
      const isCompact = it.w === 1 && it.h === 1;
      el.classList.toggle('folder-1x1', isCompact);
      el.classList.toggle('folder-open-card', !isCompact);
      renderFolderItemDom(el, it, true);
    } else {
      window.renderWidgetContent(el, it);
    }
    if (floatingBar.classList.contains('open')) {
      renderItemFloatingIcons(it, true);
    }
  }
}

function handleResizeEnd(e) {
  const ah = resizeState?.activeHandle;
  if (!ah || e.pointerId !== ah.pointerId) return;
  clearElasticVars(ah.el);
  resizeState.activeHandle = null;
  persistAll();
  const it = items.find(x => x.id === resizeState?.itemId);
  if (it && floatingBar.classList.contains('open')) {
    renderItemFloatingIcons(it, true);
  }
}

// -------------------- REFLOW AUTOMÁTICO --------------------
function nearestFreeSlot(it, occ, nearX, nearY) {
  let best = null, bestScore = Infinity;
  for (let y = 0; y <= ROWS - it.h; y++) {
    for (let x = 0; x <= COLS - it.w; x++) {
      const cand = { x, y, w: it.w, h: it.h };
      if (occ.some(o => overlaps(cand, o))) continue;
      const sc = Math.abs(x - nearX) + Math.abs(y - nearY) * 1.12;
      if (sc < bestScore) {
        bestScore = sc;
        best = { x, y, w: it.w, h: it.h, id: it.id };
      }
    }
  }
  return best;
}

function liveReflow(moving, tx, ty) {
  const target = { x: tx, y: ty, w: moving.w, h: moving.h, id: moving.id };
  const others = items.filter(o => o.id !== moving.id);
  const displaced = others.filter(o => overlaps(target, o));
  if (!displaced.length) return true;

  const occ = [
    target,
    ...others.filter(o => !displaced.includes(o)).map(o => ({ x: o.x, y: o.y, w: o.w, h: o.h, id: o.id }))
  ];
  const plans = [];
  for (const other of displaced) {
    const slot = nearestFreeSlot(other, occ, other.x, other.y);
    if (!slot) return false;
    plans.push({ id: other.id, x: slot.x, y: slot.y });
    occ.push({ x: slot.x, y: slot.y, w: other.w, h: other.h, id: other.id });
  }
  for (const p of plans) {
    const targetItem = items.find(o => o.id === p.id);
    if (targetItem) {
      targetItem.x = p.x;
      targetItem.y = p.y;
      const node = itemsEl.querySelector(`[data-id="${targetItem.id}"]`);
      if (node) applyBox(node, targetItem);
    }
  }
  return true;
}

// -------------------- ARRASTE + WIDGETS INTERATIVOS + CARROSSEL --------------------
function startPress(e, it, el) {
  if (e.target.closest('.resize-handle')) return;
  if (resizeState && resizeState.itemId !== it.id) {
    exitResizeMode();
  }
  if (e.button !== undefined && e.button !== 0) return;

  const isWidget = it.type === 'widget';
  const isFolder = it.type === 'folder';
  const isOpenFolder = isFolder && (it.w > 1 || it.h > 1);
  const isResizingThis = !!(resizeState && resizeState.itemId === it.id);
  const downAppBtn = e.target?.closest?.('[data-folder-app]') || null;
  const downFolderAppId = downAppBtn?.dataset?.folderApp || null;

  if (isWidget && !isResizingThis && e.target.closest('input, textarea, select, [contenteditable="true"]')) {
    hideFloatingBar(true);
    return;
  }

  // Pasta 1×1 comporta-se igual a ícone 1×1 (abre 100% de primeira!). Pasta aberta fora da edição preserva scroll nativo.
  if ((!isWidget && !isOpenFolder) || isResizingThis) {
    e.preventDefault();
  }
  if (!isResizingThis) {
    hideFloatingBar(true);
  }

  const liveEl = itemsEl.querySelector(`[data-id="${it.id}"]`) || el;
  const er = liveEl.getBoundingClientRect();
  const press = {
    it,
    el: liveEl,
    pointerId: e.pointerId,
    startX: e.clientX,
    startY: e.clientY,
    offsetX: e.clientX - er.left,
    offsetY: e.clientY - er.top,
    moved: false,
    activated: false,
    pillShown: false,
    isInteractiveWidgetTap: (isWidget || isOpenFolder) && !isResizingThis,
    downFolderAppId,
    extractFromEditFolder: !!(isResizingThis && isOpenFolder && downFolderAppId),
    timer: null,
    lastCell: null,
    target: null,
    baseline: items.map(o => ({ id: o.id, x: o.x, y: o.y })),
    edgeTimer: null,
    edgeDirection: 0,
    blockedEdgeHit: 0,
    lastX: e.clientX,
    lastY: e.clientY
  };
  drag = press;

  if (press.extractFromEditFolder) {
    // Captura no workspace permanente para que, se a pasta de 2 apps se desfizer no meio do puxão, o Android nunca cancele o ponteiro!
    workspace.setPointerCapture?.(e.pointerId);
    return;
  }

  if (!press.isInteractiveWidgetTap) {
    liveEl.setPointerCapture?.(e.pointerId);
  }

  press.timer = setTimeout(() => {
    if (drag !== press) return;
    press.activated = true;
    press.pillShown = true;
    try { document.activeElement?.blur?.(); } catch {}
    liveEl.setPointerCapture?.(e.pointerId);
    haptic(10);
    workspace.classList.add('drag-active');
    liveEl.classList.add('dragging');
    liveEl.style.zIndex = '15';
    renderItemFloatingIcons(it, false);
  }, 360);
}

function animateItemsSlideIn(dir) {
  const cls = dir >= 0 ? 'page-enter-next' : 'page-enter-prev';
  itemsEl.classList.remove('page-leave-next', 'page-leave-prev', 'page-enter-next', 'page-enter-prev');
  itemsEl.classList.add(cls);
  void itemsEl.offsetWidth;
  requestAnimationFrame(() => itemsEl.classList.remove(cls));
}

function moveDraggedItemToPage(d, targetIndex) {
  if (!d || targetIndex < 0) return false;

  if (targetIndex >= pages.length) {
    if (pages.length >= MAX_PAGES) return false;
    pages.push({ id: 'page-' + Date.now(), items: [] });
  }

  const targetPage = pages[targetIndex];
  const sourceIndex = pages.findIndex(p => p.id === currentPageId);
  if (!targetPage || targetIndex === sourceIndex) return false;

  const slideDir = targetIndex > sourceIndex ? 1 : -1;
  releaseWorkspaceElastic();

  const wr = workspace.getBoundingClientRect();
  const w = d.it.w * unit + (d.it.w - 1) * GAP;
  const h = d.it.h * unit + (d.it.h - 1) * GAP;

  if (!d.pageChanged) {
    for (const p of d.baseline) {
      const orig = items.find(o => o.id === p.id);
      if (orig) { orig.x = p.x; orig.y = p.y; }
    }
    persistAll();
    d.sourcePage = currentPage();
    d.sourceItem = d.it;
    d.pageChanged = true;
    d.el.style.position = 'fixed';
    d.el.style.left = Math.max(wr.left, Math.min(wr.right - w, d.lastX - d.offsetX)) + 'px';
    d.el.style.top = Math.max(wr.top, Math.min(wr.bottom - h, d.lastY - d.offsetY)) + 'px';
    d.el.style.margin = '0';
    d.el.style.zIndex = '9999';
    document.body.append(d.el);
  }

  currentPageId = targetPage.id;
  items = targetPage.items;
  haptic(12);
  render();
  animateItemsSlideIn(slideDir);
  renderPageIndicator();

  d.baseline = items.map(o => ({ id: o.id, x: o.x, y: o.y }));
  d.lastCell = null;
  d.target = null;
  d.edgeDirection = 0;
  d.blockedEdgeHit = 0;
  d.el.classList.add('dragging');
  workspace.classList.add('drag-active');
  return true;
}

function updateDragEdge(d, e) {
  const bounds = workspace.getBoundingClientRect();
  const edgeSize = 36;
  let dir = 0;
  let pushDepth = 0;

  if (e.clientX >= bounds.right - edgeSize) {
    dir = 1;
    pushDepth = Math.max(0, e.clientX - (bounds.right - edgeSize));
  } else if (e.clientX <= bounds.left + edgeSize) {
    dir = -1;
    pushDepth = Math.max(0, (bounds.left + edgeSize) - e.clientX);
  }

  if (!dir) {
    clearTimeout(d.edgeTimer);
    d.edgeTimer = null;
    d.edgeDirection = 0;
    if (d.blockedEdgeHit) {
      d.blockedEdgeHit = 0;
      releaseWorkspaceElastic();
    }
    return;
  }

  const idx = pages.findIndex(p => p.id === currentPageId);
  const canGoLeft = dir === -1 && idx > 0;
  const canGoRightExisting = dir === 1 && idx + 1 < pages.length;
  const hasOtherItemHere = currentPage().items.some(o => o.id !== d.it.id);
  const canSpawnRight = dir === 1 && idx === pages.length - 1 && pages.length < MAX_PAGES && hasOtherItemHere;

  if (!canGoLeft && !canGoRightExisting && !canSpawnRight) {
    clearTimeout(d.edgeTimer);
    d.edgeTimer = null;
    d.edgeDirection = 0;
    setWorkspaceElastic(-dir * Math.abs(dampOverscroll(pushDepth * 1.15, 16, 28)));
    if (d.blockedEdgeHit !== dir && pushDepth > 8) {
      d.blockedEdgeHit = dir;
      haptic(12);
    }
    return;
  }

  if (d.blockedEdgeHit) {
    d.blockedEdgeHit = 0;
    releaseWorkspaceElastic();
  }

  if (d.edgeDirection === dir && d.edgeTimer) return;
  clearTimeout(d.edgeTimer);
  d.edgeDirection = dir;
  d.edgeTimer = setTimeout(() => {
    d.edgeTimer = null;
    if (drag !== d || !d.activated || !d.moved) return;
    const cur = pages.findIndex(p => p.id === currentPageId);
    if (dir === -1 && cur > 0) moveDraggedItemToPage(d, cur - 1);
    else if (dir === 1) moveDraggedItemToPage(d, cur + 1);
  }, 680);
}

function moveDrag(e) {
  if (resizeState?.activeHandle) {
    handleResizeMove(e);
    return;
  }
  const d = drag;
  if (!d || e.pointerId !== d.pointerId) return;
  d.lastX = e.clientX;
  d.lastY = e.clientY;
  const dist = Math.abs(e.clientX - d.startX) + Math.abs(e.clientY - d.startY);

  // Em modo de edição da pasta aberta: puxar um ícone lá de dentro arranca o app direto pra Home!
  if (d.extractFromEditFolder) {
    if (dist > 10) {
      const folderItem = d.it;
      const appToExtract = d.downFolderAppId;
      drag = null;
      extractAppFromFolderIntoLiveDrag(folderItem, appToExtract, e);
    }
    return;
  }

  if (!d.activated) {
    const moveThresh = e.pointerType === 'mouse' ? 7 : 14;
    if (dist > moveThresh) {
      clearTimeout(d.timer);
      if ((e.pointerType === 'mouse' && !d.isInteractiveWidgetTap) || (resizeState && resizeState.itemId === d.it.id)) {
        d.activated = true;
        d.moved = true;
        resizeState = null;
        d.el.classList.remove('resizing');
        d.el.querySelectorAll('.resize-handle, .resize-frame').forEach(n => n.remove());
        hideFloatingBar(true);
        workspace.classList.add('drag-active');
        d.el.classList.add('dragging');
        d.el.style.zIndex = '15';
      } else {
        // Se for pasta em LINHA com scroll horizontal ativo, deixa rolar a lista sem trocar a página da Home!
        if (d.it.type === 'folder' && d.it.h === 1 && d.it.w > 1) {
          const sc = d.el.querySelector('.folder-scroll-list.layout-row');
          if (sc && sc.scrollWidth > sc.clientWidth + 2) {
            drag = null;
            return;
          }
        }
        const dx = e.clientX - d.startX, dy = e.clientY - d.startY;
        if (Math.abs(dx) > Math.abs(dy) * 1.15) {
          pageSwipe = { x: d.startX, y: d.startY, t: Date.now(), bounced: false, lockedHorizontal: true };
          drag = null;
          const idx = pages.findIndex(p => p.id === currentPageId);
          const res = updateSwipeVisual(dx, idx);
          if (res.blocked && !pageSwipe.bounced && Math.abs(dx) > 24) {
            pageSwipe.bounced = true;
            haptic(10);
          }
          return;
        }
        drag = null;
        return;
      }
    } else {
      return;
    }
  }

  if (e.cancelable) e.preventDefault();

  if (dist > 5) {
    d.moved = true;
    if (resizeState) {
      resizeState = null;
      d.el.classList.remove('resizing');
      d.el.querySelectorAll('.resize-handle, .resize-frame').forEach(n => n.remove());
    }
    if (d.pillShown) {
      hideFloatingBar();
      d.pillShown = false;
    }
  }
  if (!d.moved) return;

  updateDragEdge(d, e);
  const wr = workspace.getBoundingClientRect(), it = d.it;
  const w = it.w * unit + (it.w - 1) * GAP;
  const h = it.h * unit + (it.h - 1) * GAP;
  let px = Math.max(0, Math.min(wr.width - w, e.clientX - wr.left - d.offsetX));
  let py = Math.max(0, Math.min(wr.height - h, e.clientY - wr.top - d.offsetY));

  if (d.pageChanged) {
    d.el.style.left = Math.max(wr.left, Math.min(wr.right - w, e.clientX - d.offsetX)) + 'px';
    d.el.style.top = Math.max(wr.top, Math.min(wr.bottom - h, e.clientY - d.offsetY)) + 'px';
  } else {
    d.el.style.left = px + 'px';
    d.el.style.top = py + 'px';
  }

  // Detecção de criação/adição em Pasta (apenas arrastando app 1×1 sobre o centro de outro app ou pasta!)
  if (it.type === 'app') {
    const cx = px + w / 2;
    const cy = py + h / 2;
    let hitTarget = null;
    // Verifica contra a posição atual (ou baseline se já estiver em hover) para o alvo NUNCA fugir do dedo!
    for (const o of items) {
      if (o.id === it.id || o.type === 'widget') continue;
      const basePos = d.baseline.find(b => b.id === o.id);
      const checkBox = basePos ? { x: basePos.x, y: basePos.y, w: o.w, h: o.h } : o;
      const od = dims(checkBox);
      const padX = od.width * 0.16;
      const padY = od.height * 0.16;
      if (cx >= od.left + padX && cx <= od.left + od.width - padX && cy >= od.top + padY && cy <= od.top + od.height - padY) {
        hitTarget = o;
        break;
      }
    }

    if (hitTarget) {
      if (d.mergeHoverId !== hitTarget.id) {
        clearTimeout(d.mergeTimer);
        clearFolderMergeHighlight();
        d.mergeHoverId = hitTarget.id;
        d.mergeLockedId = null;
        // Restaura posições originais para o alvo ficar imóvel esperando a fusão
        for (const p of d.baseline) {
          const orig = items.find(o => o.id === p.id);
          if (orig) { orig.x = p.x; orig.y = p.y; }
        }
        items.forEach(o => {
          if (o.id !== it.id) {
            const node = itemsEl.querySelector(`[data-id="${o.id}"]`);
            if (node) applyBox(node, o);
          }
        });
        d.lastCell = null;
        hideDropSlot();
        d.mergeTimer = setTimeout(() => {
          if (drag !== d || d.mergeHoverId !== hitTarget.id) return;
          d.mergeLockedId = hitTarget.id;
          hideDropSlot();
          haptic(12);
          const tNode = itemsEl.querySelector(`[data-id="${hitTarget.id}"]`);
          if (tNode) tNode.classList.add('folder-merge-target');
        }, 160);
      }
      // Congela o liveReflow IMEDIATAMENTE enquanto o dedo estiver no centro do alvo!
      return;
    } else if (d.mergeHoverId || d.mergeLockedId) {
      clearTimeout(d.mergeTimer);
      d.mergeTimer = null;
      d.mergeHoverId = null;
      d.mergeLockedId = null;
      clearFolderMergeHighlight();
    }
  }

  const step = unit + GAP;
  const tx = Math.max(0, Math.min(COLS - it.w, Math.round(px / step)));
  const ty = Math.max(0, Math.min(ROWS - it.h, Math.round(py / step)));
  const key = tx + ',' + ty;

  showDropSlot(tx, ty, it.w, it.h);

  if (key !== d.lastCell) {
    d.lastCell = key;
    for (const p of d.baseline) {
      const orig = items.find(o => o.id === p.id);
      if (orig) { orig.x = p.x; orig.y = p.y; }
    }
    items.forEach(o => {
      if (o.id !== it.id) {
        const node = itemsEl.querySelector(`[data-id="${o.id}"]`);
        if (node) applyBox(node, o);
      }
    });
    liveReflow(it, tx, ty);
    d.target = { x: tx, y: ty };
  }
}

function endDrag(e) {
  if (resizeState?.activeHandle) {
    handleResizeEnd(e);
    return;
  }
  const d = drag;
  if (!d || e.pointerId !== d.pointerId) return;
  clearTimeout(d.timer);
  clearTimeout(d.edgeTimer);
  clearTimeout(d.mergeTimer);
  clearFolderMergeHighlight();
  drag = null;

  hideDropSlot();
  releaseWorkspaceElastic();

  // Soltou um app travado no centro de outro app/pasta -> cria ou adiciona na pasta!
  if (d.activated && d.mergeLockedId && d.it.type === 'app') {
    const targetItem = items.find(o => o.id === d.mergeLockedId);
    if (targetItem && (targetItem.type === 'app' || targetItem.type === 'folder')) {
      if (d.pageChanged && d.sourcePage) {
        d.sourcePage.items = d.sourcePage.items.filter(o => o.id !== d.sourceItem.id);
        d.el.remove();
      } else {
        items = items.filter(o => o.id !== d.it.id);
        const cp = currentPage();
        if (cp) cp.items = items;
      }
      document.getElementById('folderOverlay')?.classList.remove('extracting-pass');
      closeFolderModal(true);
      mergeAppIntoFolderTarget(d.it, targetItem);
      workspace.classList.remove('drag-active');
      cleanupEmptyPages();
      persistAll();
      render();
      renderPageIndicator();
      haptic(14);
      return;
    }
  }

  if (!d.activated) {
    if (!d.moved) {
      if (d.it.type === 'widget') {
        if (resizeState?.itemId === d.it.id) {
          renderItemFloatingIcons(d.it, false);
        }
        return;
      }
      if (d.it.type === 'folder') {
        const clickedAppId = d.downFolderAppId || e.target?.closest?.('[data-folder-app]')?.dataset?.folderApp || null;
        if (resizeState?.itemId === d.it.id) {
          renderItemFloatingIcons(d.it, false);
          return;
        }
        if (d.it.w === 1 && d.it.h === 1) {
          openFolderModal(d.it.id);
        } else if (clickedAppId) {
          openInstalledApp(clickedAppId);
        }
        return;
      }
      const sys = window.getSystemApp?.(d.it.appId);
      if (sys?.onOpen) sys.onOpen();
      else if (d.it.appId) openInstalledApp(d.it.appId);
    }
    return;
  }

  if (d.pageChanged) {
    const src = d.sourcePage;
    if (src && src.id !== currentPageId) {
      src.items = src.items.filter(o => o.id !== d.sourceItem.id);
    }
    d.it.x = d.target ? d.target.x : 0;
    d.it.y = d.target ? d.target.y : 0;
    if (!items.some(o => o.id === d.it.id)) items.push(d.it);
    d.el.remove();
    d.el.style.position = '';
    d.el.style.left = '';
    d.el.style.top = '';
    d.el.style.margin = '';
    d.el.style.zIndex = '';
  } else if (d.moved && d.target) {
    d.it.x = d.target.x;
    d.it.y = d.target.y;
  }

  d.el.classList.remove('dragging');
  d.el.style.zIndex = '';

  const fOv = document.getElementById('folderOverlay');
  if (fOv?.classList.contains('extracting-pass')) {
    fOv.classList.remove('extracting-pass');
    closeFolderModal(true);
  }

  if (d.moved || d.pageChanged) {
    // Se a página estava 100% lotada ao puxar um app de uma pasta com 3+ apps, joga p/ próxima página sem sobrepor!
    if (items.some(o => o.id !== d.it.id && overlaps(d.it, o))) {
      const fSlot = firstFit(d.it.w, d.it.h, d.it.id);
      if (fSlot) {
        d.it.x = fSlot.x;
        d.it.y = fSlot.y;
      } else {
        items = items.filter(o => o.id !== d.it.id);
        const cp = currentPage();
        if (cp) cp.items = items;
        let placedNext = false;
        for (const pg of pages) {
          if (pg.id === currentPageId) continue;
          const fitPg = findFirstFitInList(pg.items, d.it.w, d.it.h, COLS, ROWS);
          if (fitPg) {
            d.it.x = fitPg.x; d.it.y = fitPg.y;
            pg.items.push(d.it);
            placedNext = true;
            break;
          }
        }
        if (!placedNext) {
          d.it.x = 0; d.it.y = 0;
          pages.push({ id: 'page-' + Date.now(), items: [d.it] });
          if (pages.length > MAX_PAGES) MAX_PAGES = pages.length;
        }
      }
    }
    workspace.classList.remove('drag-active');
    persistAll();
    cleanupEmptyPages();
    render();
    renderPageIndicator();
    return;
  }

  if (d.it.type === 'widget' || d.it.type === 'folder') {
    enterResizeMode(d.it.id);
    renderItemFloatingIcons(d.it, true);
  } else {
    workspace.classList.remove('drag-active');
    render();
    if (floatingBar.classList.contains('open')) {
      renderItemFloatingIcons(d.it, true);
    }
  }
}

// -------------------- MOTOR DE PASTAS (1×1 COMPACTA ↔ 2×2 GRANDE INTERATIVA) --------------------
let openFolderId = null;

function clearFolderMergeHighlight() {
  itemsEl.querySelectorAll('.folder-merge-target').forEach(n => n.classList.remove('folder-merge-target'));
}

function mergeAppIntoFolderTarget(draggedApp, target) {
  const newEntry = {
    appId: draggedApp.appId,
    name: draggedApp.name || draggedApp.appId,
    iconUrl: draggedApp.iconUrl || ''
  };
  if (target.type === 'folder') {
    if (!Array.isArray(target.apps)) target.apps = [];
    if (!target.apps.some(a => a.appId === newEntry.appId)) {
      target.apps.push(newEntry);
    }
    return;
  }
  // Converte o app alvo em uma pasta 1×1 com os dois apps dentro
  const firstEntry = {
    appId: target.appId,
    name: target.name || target.appId,
    iconUrl: target.iconUrl || ''
  };
  target.type = 'folder';
  target.name = 'Pasta';
  target.apps = [firstEntry, newEntry];
  delete target.appId;
  delete target.iconUrl;
  target.w = 1;
  target.h = 1;
}

function renderFolderItemDom(el, it, force = false) {
  const apps = Array.isArray(it.apps) ? it.apps : [];
  const sig = `${it.w}x${it.h}:${it.name}:${apps.map(a => `${a.appId}:${resolveBestIconSrc(a).length}:${appBadgesMap.get(a.appId) || ''}`).join('|')}`;
  if (!force && el.dataset.folderSig === sig) return;
  el.dataset.folderSig = sig;

  // Preserva alças de redimensionamento se estiver em modo de edição!
  const preservedHandles = [...el.querySelectorAll('.resize-frame, .resize-handle')];
  el.innerHTML = '';

  if (it.w === 1 && it.h === 1) {
    // Pasta 1×1 Compacta: alinhada no pixel com os outros ícones da Home
    const wrap = document.createElement('div');
    wrap.className = 'folder-mini-wrap';
    const mini = document.createElement('div');
    mini.className = 'folder-mini-box';
    apps.slice(0, 4).forEach(a => {
      const src = resolveBestIconSrc(a);
      if (src) mini.append(getCachedIconImg(src));
      else {
        const sp = document.createElement('span');
        sp.innerHTML = a.appId === 'kalu-store' ? IC.store : IC.defaultApp;
        mini.append(sp);
      }
    });
    wrap.append(mini);
    const nm = document.createElement('span');
    nm.className = 'name';
    nm.textContent = it.name || 'Pasta';
    el.append(wrap, nm);
  } else {
    // Pasta Aberta na Home: Linha (h===1), Coluna (w===1) ou GridView (w>1 && h>1)
    const scroller = document.createElement('div');
    let layoutCls = 'layout-grid';
    if (it.h === 1 && it.w > 1) layoutCls = 'layout-row';
    else if (it.w === 1 && it.h > 1) layoutCls = 'layout-col';
    scroller.className = `folder-scroll-list ${layoutCls}`;
    if (layoutCls === 'layout-grid') {
      scroller.style.setProperty('--fcols', String(Math.max(2, it.w)));
    }

    for (const a of apps) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'folder-live-slot';
      btn.dataset.folderApp = a.appId;
      btn.setAttribute('aria-label', formatCleanAppName(a.name, a.appId));
      const src = resolveBestIconSrc(a);
      if (src) btn.append(getCachedIconImg(src));
      else btn.innerHTML = a.appId === 'kalu-store' ? IC.store : IC.defaultApp;
      scroller.append(btn);
    }
    el.append(scroller);
  }

  for (const hNode of preservedHandles) el.append(hNode);
}

function toggleFolderSize(folderId) {
  const f = items.find(x => x.id === folderId && x.type === 'folder');
  if (!f) return;
  if (f.w === 2) {
    f.w = 1;
    f.h = 1;
  } else {
    if (COLS < 2 || ROWS < 2) return;
    const prevW = f.w, prevH = f.h, prevX = f.x, prevY = f.y;
    f.w = 2;
    f.h = 2;
    const tx = Math.max(0, Math.min(COLS - 2, f.x));
    const ty = Math.max(0, Math.min(ROWS - 2, f.y));
    f.x = tx;
    f.y = ty;
    if (!liveReflow(f, tx, ty)) {
      const fit = firstFit(2, 2, f.id);
      if (fit) {
        f.x = fit.x;
        f.y = fit.y;
      } else {
        f.w = prevW; f.h = prevH; f.x = prevX; f.y = prevY;
        toast('Sem espaço para 2×2');
        return;
      }
    }
  }
  persistAll();
  render();
}

function dissolveFolderOnHome(folderId) {
  const idx = items.findIndex(x => x.id === folderId && x.type === 'folder');
  if (idx < 0) return;
  const f = items[idx];
  const apps = Array.isArray(f.apps) ? f.apps : [];
  items.splice(idx, 1);

  for (const a of apps) {
    const newItem = {
      id: 'app-' + a.appId + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
      type: 'app',
      appId: a.appId,
      name: a.name || a.appId,
      iconUrl: a.iconUrl || '',
      w: 1, h: 1, x: f.x, y: f.y
    };
    const fit = firstFit(1, 1);
    if (fit) {
      newItem.x = fit.x;
      newItem.y = fit.y;
      items.push(newItem);
    } else {
      pages.push({ id: 'page-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5), items: [{ ...newItem, x: 0, y: 0 }] });
      if (pages.length > MAX_PAGES) MAX_PAGES = pages.length;
    }
  }
  const cp = currentPage();
  if (cp) cp.items = items;
  persistAll();
  render();
  renderPageIndicator();
}

let folderCloseTimer = null;

function computeFolderMorphTransform(folderId, modalEl) {
  const folderNode = itemsEl.querySelector(`[data-id="${folderId}"]`);
  const anchor = folderNode?.querySelector('.folder-mini-box') || folderNode;
  if (!anchor || !modalEl) return null;
  const sr = anchor.getBoundingClientRect();
  const mr = modalEl.getBoundingClientRect();
  if (!sr.width || !mr.width) return null;
  const dx = (sr.left + sr.width / 2) - (mr.left + mr.width / 2);
  const dy = (sr.top + sr.height / 2) - (mr.top + mr.height / 2);
  const sx = Math.max(0.16, sr.width / mr.width);
  const sy = Math.max(0.16, sr.height / mr.height);
  return { sr, mr, dx, dy, sx, sy, folderNode };
}

function positionFolderModalNearOrigin(folderId, modalEl) {
  const folderNode = itemsEl.querySelector(`[data-id="${folderId}"]`);
  const anchor = folderNode?.querySelector('.folder-mini-box') || folderNode;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const mw = modalEl.offsetWidth || 296;
  const mh = modalEl.offsetHeight || 210;

  if (!anchor) {
    modalEl.style.left = Math.round((vw - mw) / 2) + 'px';
    modalEl.style.top = Math.round((vh - mh) / 2) + 'px';
    return;
  }
  const sr = anchor.getBoundingClientRect();
  const cx = sr.left + sr.width / 2;
  const cy = sr.top + sr.height / 2;
  const padX = 14;
  const padTop = 18;
  const padBot = 42;
  const targetLeft = Math.max(padX, Math.min(vw - mw - padX, Math.round(cx - mw / 2)));
  const targetTop = Math.max(padTop, Math.min(vh - mh - padBot, Math.round(cy - mh * 0.36)));
  modalEl.style.left = targetLeft + 'px';
  modalEl.style.top = targetTop + 'px';
}

function openFolderModal(folderId) {
  const f = items.find(x => x.id === folderId && x.type === 'folder');
  if (!f) return;
  clearTimeout(folderCloseTimer);
  itemsEl.querySelectorAll('.folder-morph-hidden').forEach(n => n.classList.remove('folder-morph-hidden'));

  openFolderId = folderId;
  hideFloatingBar(true);

  const ov = document.getElementById('folderOverlay');
  const modal = document.getElementById('folderModal');
  const titleIn = document.getElementById('folderTitleInput');
  if (!ov || !modal) return;

  if (titleIn) titleIn.value = f.name || 'Pasta';
  ov.classList.remove('extracting-pass', 'visible');
  modal.classList.remove('morphing-closed');
  ov.classList.add('open');
  ov.setAttribute('aria-hidden', 'false');
  syncBackGuardState();

  renderFolderModalGrid();
  positionFolderModalNearOrigin(folderId, modal);

  const morph = computeFolderMorphTransform(folderId, modal);
  if (morph) {
    morph.folderNode?.classList.add('folder-morph-hidden');
    modal.style.transition = 'none';
    modal.style.transform = `translate3d(${morph.dx.toFixed(1)}px, ${morph.dy.toFixed(1)}px, 0) scale(${morph.sx.toFixed(3)}, ${morph.sy.toFixed(3)})`;
    modal.style.borderRadius = '42px';
    modal.style.opacity = '0.55';
    void modal.offsetWidth;

    requestAnimationFrame(() => {
      ov.classList.add('visible');
      modal.style.transition = 'transform 0.46s cubic-bezier(0.22, 1, 0.36, 1), border-radius 0.46s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.22s ease';
      modal.style.transform = 'translate3d(0, 0, 0) scale(1, 1)';
      modal.style.borderRadius = '28px';
      modal.style.opacity = '1';
    });
  } else {
    ov.classList.add('visible');
  }
  haptic(8);
}

function closeFolderModal(instant = false) {
  clearTimeout(folderCloseTimer);
  const closingId = openFolderId;
  openFolderId = null;
  const ov = document.getElementById('folderOverlay');
  const modal = document.getElementById('folderModal');
  if (!ov || !ov.classList.contains('open')) {
    itemsEl.querySelectorAll('.folder-morph-hidden').forEach(n => n.classList.remove('folder-morph-hidden'));
    return;
  }

  try { document.getElementById('folderTitleInput')?.blur?.(); } catch {}

  if (instant || !closingId || !modal) {
    ov.classList.remove('open', 'visible', 'extracting-pass');
    ov.setAttribute('aria-hidden', 'true');
    if (modal) {
      modal.classList.remove('morphing-closed');
      modal.style.transition = '';
      modal.style.transform = '';
      modal.style.opacity = '';
    }
    itemsEl.querySelectorAll('.folder-morph-hidden').forEach(n => n.classList.remove('folder-morph-hidden'));
    return;
  }

  const morph = computeFolderMorphTransform(closingId, modal);
  ov.classList.remove('visible');
  modal.classList.add('morphing-closed');

  if (morph) {
    modal.style.transition = 'transform 0.34s cubic-bezier(0.22, 1, 0.36, 1), border-radius 0.34s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.28s ease';
    modal.style.transform = `translate3d(${morph.dx.toFixed(1)}px, ${morph.dy.toFixed(1)}px, 0) scale(${morph.sx.toFixed(3)}, ${morph.sy.toFixed(3)})`;
    modal.style.borderRadius = '44px';
    modal.style.opacity = '0.2';
  }

  folderCloseTimer = setTimeout(() => {
    ov.classList.remove('open', 'visible', 'extracting-pass');
    ov.setAttribute('aria-hidden', 'true');
    modal.classList.remove('morphing-closed');
    modal.style.transition = '';
    modal.style.transform = '';
    modal.style.opacity = '';
    itemsEl.querySelectorAll('.folder-morph-hidden').forEach(n => n.classList.remove('folder-morph-hidden'));
  }, 320);
}

function extractAppFromFolderIntoLiveDrag(folder, appId, pointerEv) {
  if (!folder || !Array.isArray(folder.apps)) return;
  const idx = folder.apps.findIndex(a => a.appId === appId);
  if (idx < 0) return;
  const [popped] = folder.apps.splice(idx, 1);

  // Se sobrar 1 ou 0 apps, remove o objeto da pasta e cria um ícone de app NOVO (com ID novo = zero lixo visual no DOM!)
  if (folder.apps.length <= 1) {
    const fIdx = items.findIndex(x => x.id === folder.id);
    if (fIdx >= 0) items.splice(fIdx, 1);
    const last = folder.apps[0];
    if (last) {
      items.push({
        id: 'app-' + last.appId + '-' + Date.now() + '-r',
        type: 'app',
        appId: last.appId,
        name: formatCleanAppName(last.name, last.appId),
        iconUrl: last.iconUrl || '',
        w: 1, h: 1,
        x: Math.max(0, Math.min(COLS - 1, folder.x)),
        y: Math.max(0, Math.min(ROWS - 1, folder.y))
      });
    }
  }

  resizeState = null;
  hideFloatingBar(true);
  itemsEl.querySelectorAll('.folder-morph-hidden').forEach(n => n.classList.remove('folder-morph-hidden'));

  // Posição inicial livre próxima ao dedo
  const wr = workspace.getBoundingClientRect();
  const step = unit + GAP;
  const nearX = Math.max(0, Math.min(COLS - 1, Math.round((pointerEv.clientX - wr.left - unit / 2) / step)));
  const nearY = Math.max(0, Math.min(ROWS - 1, Math.round((pointerEv.clientY - wr.top - unit / 2) / step)));
  const nearFree = !items.some(o => overlaps({ x: nearX, y: nearY, w: 1, h: 1 }, o))
    ? { x: nearX, y: nearY }
    : (firstFit(1, 1) || { x: nearX, y: nearY });

  const extractedItem = {
    id: 'app-' + popped.appId + '-' + Date.now() + '-x',
    type: 'app',
    appId: popped.appId,
    name: formatCleanAppName(popped.name, popped.appId),
    iconUrl: popped.iconUrl || '',
    w: 1, h: 1,
    x: nearFree.x,
    y: nearFree.y
  };

  items.push(extractedItem);
  const cp = currentPage();
  if (cp) cp.items = items;

  // Força re-render da pasta restante (se ainda existir) e cria o nó do app extraído
  const remFolderEl = itemsEl.querySelector(`[data-id="${folder.id}"]`);
  if (remFolderEl) delete remFolderEl.dataset.folderSig;
  render();

  const extractedNode = itemsEl.querySelector(`[data-id="${extractedItem.id}"]`);
  if (!extractedNode) return;

  workspace.classList.add('drag-active');
  extractedNode.classList.add('dragging');
  extractedNode.style.zIndex = '15';

  drag = {
    it: extractedItem,
    el: extractedNode,
    pointerId: pointerEv.pointerId,
    startX: pointerEv.clientX,
    startY: pointerEv.clientY,
    offsetX: unit / 2,
    offsetY: unit / 2,
    moved: true,
    activated: true,
    pillShown: false,
    isInteractiveWidgetTap: false,
    downFolderAppId: null,
    extractFromEditFolder: false,
    timer: null,
    lastCell: null,
    target: { x: extractedItem.x, y: extractedItem.y },
    baseline: items.map(o => ({ id: o.id, x: o.x, y: o.y })),
    edgeTimer: null,
    edgeDirection: 0,
    blockedEdgeHit: 0,
    lastX: pointerEv.clientX,
    lastY: pointerEv.clientY
  };

  haptic(12);
  moveDrag(pointerEv);
}

function renderFolderModalGrid() {
  const gridEl = document.getElementById('folderAppsGrid');
  const ov = document.getElementById('folderOverlay');
  const modal = document.getElementById('folderModal');
  const f = items.find(x => x.id === openFolderId && x.type === 'folder');
  if (!gridEl || !f) {
    closeFolderModal(true);
    return;
  }
  gridEl.innerHTML = '';

  for (const a of (f.apps || [])) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'folder-app-tile';
    const ico = document.createElement('span');
    ico.className = 'ft-ico';
    const src = resolveBestIconSrc(a);
    if (src) ico.append(getCachedIconImg(src));
    else ico.innerHTML = a.appId === 'kalu-store' ? IC.store : IC.defaultApp;
    const nm = document.createElement('span');
    nm.className = 'ft-name';
    nm.textContent = formatCleanAppName(a.name, a.appId);
    btn.append(ico, nm);

    // Toque rápido abre o app; arrastar p/ fora do card líquido puxa o app direto pro dedo na Home!
    let tileGesture = null;
    btn.addEventListener('pointerdown', e => {
      if (e.button !== undefined && e.button !== 0) return;
      e.stopPropagation();
      btn.setPointerCapture?.(e.pointerId);
      tileGesture = { id: e.pointerId, sx: e.clientX, sy: e.clientY, moved: false, extracted: false };
    });

    btn.addEventListener('pointermove', e => {
      if (!tileGesture || e.pointerId !== tileGesture.id) return;
      if (tileGesture.extracted) {
        moveDrag(e);
        return;
      }
      const dx = e.clientX - tileGesture.sx;
      const dy = e.clientY - tileGesture.sy;
      const dist = Math.hypot(dx, dy);
      if (!tileGesture.moved && dist > 9) {
        tileGesture.moved = true;
        btn.style.transition = 'none';
        btn.style.zIndex = '20';
      }
      if (tileGesture.moved) {
        btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(1.08)`;
        const mr = modal.getBoundingClientRect();
        const pad = 6;
        const outside = e.clientX < mr.left + pad || e.clientX > mr.right - pad || e.clientY < mr.top + pad || e.clientY > mr.bottom - pad;
        if (outside) {
          tileGesture.extracted = true;
          ov.classList.add('extracting-pass');
          openFolderId = null;
          extractAppFromFolderIntoLiveDrag(f, a.appId, e);
        }
      }
    });

    const finishTileGesture = e => {
      if (!tileGesture || e.pointerId !== tileGesture.id) return;
      const g = tileGesture;
      tileGesture = null;
      if (g.extracted) {
        endDrag(e);
        ov.classList.remove('extracting-pass');
        closeFolderModal(true);
        return;
      }
      btn.style.transition = '';
      btn.style.transform = '';
      btn.style.zIndex = '';
      if (!g.moved && e.type === 'pointerup') {
        haptic(8);
        closeFolderModal(true);
        openInstalledApp(a.appId);
      }
    };

    btn.addEventListener('pointerup', finishTileGesture);
    btn.addEventListener('pointercancel', finishTileGesture);
    gridEl.append(btn);
  }
}

document.getElementById('folderOverlay')?.addEventListener('pointerdown', e => {
  if (e.target.id === 'folderOverlay') {
    e.preventDefault();
    e.stopPropagation();
    closeFolderModal(false);
  }
});

document.getElementById('folderTitleInput')?.addEventListener('blur', e => {
  const f = items.find(x => x.id === openFolderId && x.type === 'folder');
  if (!f) return;
  const next = e.target.value.trim() || 'Pasta';
  if (f.name !== next) {
    f.name = next;
    persistAll();
    render();
  }
});

document.getElementById('folderTitleInput')?.addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    e.preventDefault();
    e.target.blur();
  }
});

// -------------------- MULTITAREFA MULTI-INSTÂNCIA & JANELAS (× − ⤢ + RECENTES) --------------------
let runningAppId = null;
const liveWindows = new Map(); // appId -> { appId, name, iconSrc, isGlass, mode, minimized, suspended, winEl, frameEl, box, z, lastActiveAt }
let winZCounter = 10;

function getRegularLiveAppsList() {
  return [...liveWindows.values()]
    .filter(w => !SYSTEM_UI_IDS.has(w.appId))
    .sort((a, b) => (b.lastActiveAt || 0) - (a.lastActiveAt || 0));
}

function updateRunnerStageVisibility() {
  const runner = document.getElementById('appRunner');
  const visibleWins = [...liveWindows.values()].filter(w => !w.minimized && !w.suspended);
  const anyVisible = visibleWins.length > 0;
  const topWin = visibleWins.sort((a, b) => (b.z || 0) - (a.z || 0))[0] || null;

  runningAppId = topWin ? topWin.appId : null;
  runner.classList.toggle('open', anyVisible);
  runner.setAttribute('aria-hidden', anyVisible ? 'false' : 'true');
  document.body.classList.toggle('runner-open', anyVisible);
  document.body.classList.toggle('glass-runner-open', !!(topWin && topWin.isGlass));

  renderMinimizedDock();
  syncBackGuardState();
}

function renderMinimizedDock() {
  const dock = document.getElementById('minimizedDock');
  if (!dock) return;
  if (activeScreen.key === 'mobile') {
    dock.innerHTML = '';
    return;
  }
  const minList = [...liveWindows.values()].filter(w => w.minimized && !SYSTEM_UI_IDS.has(w.appId));
  dock.innerHTML = minList.map(w => `
    <button type="button" class="min-dock-chip" data-restore="${w.appId}">
      ${w.iconSrc ? `<img src="${w.iconSrc}" alt="">` : ''}
      <span>${w.name}</span>
    </button>
  `).join('');
  dock.querySelectorAll('[data-restore]').forEach(btn => {
    btn.onclick = () => {
      haptic(8);
      restoreMinimizedWindow(btn.dataset.restore);
    };
  });
}

function applyWindowGeometry(wObj) {
  const el = wObj.winEl;
  if (!el) return;
  el.classList.toggle('hidden-bg', !!(wObj.minimized || wObj.suspended));
  el.classList.remove('mode-windowed', 'mode-split-left', 'mode-split-right');
  el.style.zIndex = String(wObj.z || 10);

  if (activeScreen.key === 'mobile' || wObj.isGlass || wObj.mode === 'fullscreen') {
    el.style.left = '0px';
    el.style.top = '0px';
    el.style.width = '100%';
    el.style.height = '100%';
    return;
  }

  if (wObj.mode === 'split-left') {
    el.classList.add('mode-split-left');
    el.style.left = ''; el.style.top = ''; el.style.width = ''; el.style.height = '';
    return;
  }
  if (wObj.mode === 'split-right') {
    el.classList.add('mode-split-right');
    el.style.left = ''; el.style.top = ''; el.style.width = ''; el.style.height = '';
    return;
  }

  // mode === 'windowed'
  el.classList.add('mode-windowed');
  if (!wObj.box) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const ww = Math.round(Math.min(vw - 48, Math.max(460, vw * 0.68)));
    const wh = Math.round(Math.min(vh - 64, Math.max(400, vh * 0.78)));
    const offset = (liveWindows.size % 4) * 18;
    wObj.box = {
      x: Math.max(16, Math.round((vw - ww) / 2) + offset),
      y: Math.max(16, Math.round((vh - wh) / 2) + offset - 10),
      w: ww,
      h: wh
    };
  }
  el.style.left = wObj.box.x + 'px';
  el.style.top = wObj.box.y + 'px';
  el.style.width = wObj.box.w + 'px';
  el.style.height = wObj.box.h + 'px';
}

function focusWindow(appId) {
  const wObj = liveWindows.get(appId);
  if (!wObj) return;
  wObj.z = ++winZCounter;
  wObj.lastActiveAt = Date.now();
  wObj.minimized = false;
  wObj.suspended = false;
  applyWindowGeometry(wObj);
  updateRunnerStageVisibility();
}

function restoreMinimizedWindow(appId) {
  const wObj = liveWindows.get(appId);
  if (!wObj) return;
  focusWindow(appId);
}

function cycleWindowLayoutMode(appId) {
  const wObj = liveWindows.get(appId);
  if (!wObj || activeScreen.key === 'mobile' || wObj.isGlass) return;
  haptic(8);

  const otherVisible = [...liveWindows.values()].filter(
    x => x.appId !== appId && !x.isGlass && !x.minimized && !x.suspended
  ).sort((a, b) => (b.z || 0) - (a.z || 0));

  if (wObj.mode === 'fullscreen') {
    wObj.mode = 'windowed';
    applyWindowGeometry(wObj);
    return;
  }

  if (wObj.mode === 'windowed' && otherVisible.length > 0) {
    const partner = otherVisible[0];
    wObj.mode = 'split-left';
    partner.mode = 'split-right';
    partner.z = ++winZCounter;
    wObj.z = ++winZCounter;
    applyWindowGeometry(partner);
    applyWindowGeometry(wObj);
    return;
  }

  if (wObj.mode === 'split-left' || wObj.mode === 'split-right') {
    for (const ow of liveWindows.values()) {
      if (ow.mode === 'split-left' || ow.mode === 'split-right') {
        ow.mode = 'fullscreen';
        applyWindowGeometry(ow);
      }
    }
    focusWindow(appId);
    return;
  }

  wObj.mode = 'fullscreen';
  applyWindowGeometry(wObj);
}

function bindWindowControls(wObj) {
  const pill = wObj.winEl.querySelector('.win-traffic-pill');
  const corner = wObj.winEl.querySelector('.win-resize-corner');

  wObj.winEl.addEventListener('pointerdown', () => {
    if (wObj.z < winZCounter) {
      wObj.z = ++winZCounter;
      wObj.winEl.style.zIndex = String(wObj.z);
    }
  });

  if (pill) {
    pill.querySelector('.wt-btn.close').onclick = e => {
      e.stopPropagation();
      haptic(10);
      destroyAppWindow(wObj.appId);
    };
    pill.querySelector('.wt-btn.min').onclick = e => {
      e.stopPropagation();
      haptic(8);
      wObj.minimized = true;
      applyWindowGeometry(wObj);
      updateRunnerStageVisibility();
    };
    pill.querySelector('.wt-btn.max').onclick = e => {
      e.stopPropagation();
      cycleWindowLayoutMode(wObj.appId);
    };

    // Arrastar a janela pela cápsula quando em modo janela!
    let wDrag = null;
    pill.addEventListener('pointerdown', e => {
      if (e.target.closest('.wt-btn') || activeScreen.key === 'mobile') return;
      if (wObj.mode !== 'windowed') return;
      e.preventDefault();
      e.stopPropagation();
      pill.setPointerCapture?.(e.pointerId);
      focusWindow(wObj.appId);
      wObj.winEl.classList.add('dragging-win');
      wDrag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: wObj.box.x, oy: wObj.box.y };
    });
    pill.addEventListener('pointermove', e => {
      if (!wDrag || e.pointerId !== wDrag.id) return;
      wObj.box.x = Math.max(6, Math.min(window.innerWidth - 140, wDrag.ox + (e.clientX - wDrag.sx)));
      wObj.box.y = Math.max(6, Math.min(window.innerHeight - 90, wDrag.oy + (e.clientY - wDrag.sy)));
      wObj.winEl.style.left = wObj.box.x + 'px';
      wObj.winEl.style.top = wObj.box.y + 'px';
    });
    const endWDrag = () => {
      if (!wDrag) return;
      wDrag = null;
      wObj.winEl.classList.remove('dragging-win');
    };
    pill.addEventListener('pointerup', endWDrag);
    pill.addEventListener('pointercancel', endWDrag);
  }

  if (corner) {
    let rDrag = null;
    corner.addEventListener('pointerdown', e => {
      if (wObj.mode !== 'windowed') return;
      e.preventDefault();
      e.stopPropagation();
      corner.setPointerCapture?.(e.pointerId);
      focusWindow(wObj.appId);
      wObj.winEl.classList.add('dragging-win');
      rDrag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ow: wObj.box.w, oh: wObj.box.h };
    });
    corner.addEventListener('pointermove', e => {
      if (!rDrag || e.pointerId !== rDrag.id) return;
      wObj.box.w = Math.max(320, Math.min(window.innerWidth - wObj.box.x - 8, rDrag.ow + (e.clientX - rDrag.sx)));
      wObj.box.h = Math.max(260, Math.min(window.innerHeight - wObj.box.y - 24, rDrag.oh + (e.clientY - rDrag.sy)));
      wObj.winEl.style.width = wObj.box.w + 'px';
      wObj.winEl.style.height = wObj.box.h + 'px';
    });
    const endRDrag = () => {
      if (!rDrag) return;
      rDrag = null;
      wObj.winEl.classList.remove('dragging-win');
    };
    corner.addEventListener('pointerup', endRDrag);
    corner.addEventListener('pointercancel', endRDrag);
  }
}

function destroyAppWindow(appId) {
  const wObj = liveWindows.get(appId);
  if (!wObj) return;
  liveWindows.delete(appId);
  try {
    wObj.frameEl.srcdoc = '';
    wObj.winEl.remove();
  } catch {}
  updateRunnerStageVisibility();
  if (document.getElementById('recentsOverlay')?.classList.contains('open')) {
    renderRecentsCarousel();
  }
}

async function openInstalledApp(appId, launchParams = null, resumeLive = false) {
  if (!window.KaluStorage || !appId) return;
  hideFloatingBar(true);
  closeRecentsCarousel();
  if (resizeState) exitResizeMode();

  // Fecha gavetas de sistema (Perfil / Widgets) anteriores se estiver abrindo outro app
  for (const sysId of SYSTEM_UI_IDS) {
    if (sysId !== appId && liveWindows.has(sysId)) {
      destroyAppWindow(sysId);
    }
  }

  if (appBadgesMap.has(appId)) {
    appBadgesMap.delete(appId);
    render();
  }

  // Se o app já está vivo em memória (2º plano ou minimizado), reativa instantaneamente 0ms sem recarregar!
  if (resumeLive && liveWindows.has(appId) && !SYSTEM_UI_IDS.has(appId) && !launchParams) {
    for (const ow of liveWindows.values()) {
      if (ow.appId !== appId) {
        if (activeScreen.key === 'mobile') {
          ow.suspended = true;
          ow.winEl.style.transform = '';
          ow.winEl.style.opacity = '';
          applyWindowGeometry(ow);
        }
      }
    }
    const curW = liveWindows.get(appId);
    if (curW) {
      curW.winEl.style.transform = '';
      curW.winEl.style.opacity = '';
      curW.winEl.classList.add('ready');
    }
    focusWindow(appId);
    try {
      curW?.frameEl?.contentWindow?.postMessage({ type: 'KALU_HOST_EVENT', payload: { kind: 'app-resumed', appId } }, '*');
    } catch {}
    haptic(10);
    return;
  }

  let pkg = await window.KaluStorage.getAppPackage(appId);
  if (!pkg?.entryHtml && window.KaluSync) {
    toast('Sincronizando...');
    try {
      const catItem = storeCatalog.find(c => c.appId === appId) || null;
      pkg = await window.KaluSync.downloadAppPackage(appId, catItem);
      await refreshInstalledMap();
      placeAppIconOnWorkspace(pkg);
    } catch {}
  }

  if (!pkg?.entryHtml) {
    toast('Indisponível');
    return;
  }

  if (liveWindows.has(appId)) {
    destroyAppWindow(appId);
  }

  if (activeScreen.key === 'mobile' && !SYSTEM_UI_IDS.has(appId)) {
    for (const ow of liveWindows.values()) {
      ow.suspended = true;
      applyWindowGeometry(ow);
    }
  }

  const isGlass = !!(pkg.transparent || pkg.manifest?.transparent || SYSTEM_UI_IDS.has(appId));
  const host = document.getElementById('runnerWindowsHost');

  const winEl = document.createElement('div');
  winEl.className = 'app-win' + (isGlass ? ' glass-mode' : '');
  winEl.dataset.appid = appId;

  winEl.innerHTML = `
    <div class="win-traffic-pill" title="Arraste quando em janela">
      <button type="button" class="wt-btn close" aria-label="Fechar">${IC.close}</button>
      <button type="button" class="wt-btn min" aria-label="Minimizar">${IC.minus}</button>
      <button type="button" class="wt-btn max" aria-label="Janela / Dividir">${IC.expandDiag}</button>
    </div>
    <iframe
      class="app-win-frame"
      allowtransparency="true"
      sandbox="allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads"
      allow="microphone; camera; clipboard-read; clipboard-write; geolocation; autoplay"
    ></iframe>
    <div class="win-resize-corner"></div>
  `;

  const frameEl = winEl.querySelector('iframe');
  const iconSrc = pkg.iconDataUrl || window.KaluStorage.getCachedIconDataUrl(appId) || pkg.iconUrl || '';

  const wObj = {
    appId,
    name: pkg.name || appId,
    iconSrc,
    isGlass,
    mode: 'fullscreen',
    minimized: false,
    suspended: false,
    winEl,
    frameEl,
    box: null,
    z: ++winZCounter,
    lastActiveAt: Date.now()
  };

  const regLive = getRegularLiveAppsList();
  if (regLive.length >= 6) {
    const oldest = regLive[regLive.length - 1];
    if (oldest && oldest.appId !== appId) destroyAppWindow(oldest.appId);
  }
  liveWindows.set(appId, wObj);
  host.append(winEl);
  bindWindowControls(wObj);
  applyWindowGeometry(wObj);
  updateRunnerStageVisibility();

  const revealNow = () => winEl.classList.add('ready');
  frameEl.onload = revealNow;
  setTimeout(revealNow, 130);

  const launchHtml = window.KaluSync?.prepareAppLaunchHtml
    ? window.KaluSync.prepareAppLaunchHtml(pkg.entryHtml, appId, launchParams)
    : pkg.entryHtml;
  frameEl.srcdoc = launchHtml;
  haptic(10);
}
window.kaluOpenApp = openInstalledApp;

// Ir para a Home: fecha módulos de sistema (Perfil/Widgets), mas mantém apps normais VIVOS em 2º plano (Recentes / Dock)!
function closeInstalledApp(forceKillAll = false) {
  hideFloatingBar(true);
  if (forceKillAll) {
    for (const id of [...liveWindows.keys()]) destroyAppWindow(id);
    updateRunnerStageVisibility();
    return;
  }

  // Se o topo atual for um módulo de sistema (Perfil / Widgets), destrói ele e revela o que estava antes
  const visible = [...liveWindows.values()].filter(w => !w.minimized && !w.suspended).sort((a, b) => (b.z || 0) - (a.z || 0));
  if (visible[0] && SYSTEM_UI_IDS.has(visible[0].appId)) {
    destroyAppWindow(visible[0].appId);
    return;
  }

  // Suspende apps visíveis para mostrar a Home limpa, mantendo seus iframes vivos!
  for (const w of liveWindows.values()) {
    if (SYSTEM_UI_IDS.has(w.appId)) {
      destroyAppWindow(w.appId);
    } else if (!w.minimized) {
      w.suspended = true;
      w.winEl.style.transform = '';
      w.winEl.style.opacity = '';
      applyWindowGeometry(w);
      try {
        w.frameEl?.contentWindow?.postMessage({ type: 'KALU_HOST_EVENT', payload: { kind: 'app-suspended', appId: w.appId } }, '*');
      } catch {}
    }
  }
  updateRunnerStageVisibility();
}

// -------------------- CARROSSEL DE RECENTES NO CELULAR (PREVIEW AO VIVO DOS IFRAMES!) --------------------
let recentsSyncRaf = null;

function syncRecentsLivePreviews() {
  const ov = document.getElementById('recentsOverlay');
  if (!ov || !ov.classList.contains('open')) {
    recentsSyncRaf = null;
    return;
  }

  const vw = Math.max(1, window.innerWidth);
  const cards = document.querySelectorAll('#recentsTrack .recent-card');
  const seen = new Set();

  cards.forEach(card => {
    const appId = card.dataset.rcid;
    const wObj = liveWindows.get(appId);
    const slot = card.querySelector('.recent-card-preview');
    if (!wObj || !slot) return;
    seen.add(appId);

    const rect = slot.getBoundingClientRect();
    const scale = Math.max(0.1, rect.width / vw);
    const logicalH = Math.max(120, Math.round(rect.height / scale));
    const cardOp = card.style.opacity !== '' ? card.style.opacity : '1';

    wObj.winEl.classList.remove('hidden-bg');
    wObj.winEl.classList.add('in-recents', 'ready');
    wObj.winEl.style.width = vw + 'px';
    wObj.winEl.style.height = logicalH + 'px';
    wObj.winEl.style.borderRadius = Math.round(24 / scale) + 'px';
    wObj.winEl.style.transform = `translate3d(${rect.left.toFixed(1)}px, ${rect.top.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
    wObj.winEl.style.opacity = cardOp;
  });

  for (const [id, wObj] of liveWindows.entries()) {
    if (!seen.has(id)) {
      wObj.winEl.classList.remove('in-recents');
      wObj.winEl.classList.add('hidden-bg');
    }
  }

  recentsSyncRaf = requestAnimationFrame(syncRecentsLivePreviews);
}

function openRecentsCarousel() {
  hideFloatingBar(true);
  for (const sysId of SYSTEM_UI_IDS) {
    if (liveWindows.has(sysId)) destroyAppWindow(sysId);
  }
  const list = getRegularLiveAppsList();
  if (!list.length) {
    toast('Nenhum app aberto');
    return;
  }

  for (const w of list) {
    w.suspended = true;
    w.winEl.style.transform = '';
    w.winEl.style.opacity = '';
    applyWindowGeometry(w);
  }
  updateRunnerStageVisibility();

  const ov = document.getElementById('recentsOverlay');
  const closeBtn = document.getElementById('recentsCloseBtn');
  if (closeBtn) closeBtn.innerHTML = IC.trash;
  document.body.classList.add('recents-open');
  ov.classList.add('open');
  ov.setAttribute('aria-hidden', 'false');
  syncBackGuardState();
  renderRecentsCarousel();

  if (recentsSyncRaf) cancelAnimationFrame(recentsSyncRaf);
  recentsSyncRaf = requestAnimationFrame(syncRecentsLivePreviews);
  haptic(12);
}

function closeRecentsCarousel() {
  if (recentsSyncRaf) {
    cancelAnimationFrame(recentsSyncRaf);
    recentsSyncRaf = null;
  }
  document.body.classList.remove('recents-open');
  for (const wObj of liveWindows.values()) {
    wObj.winEl.classList.remove('in-recents');
    wObj.winEl.style.borderRadius = '';
    wObj.winEl.style.transform = '';
    wObj.winEl.style.opacity = '';
    applyWindowGeometry(wObj);
  }
  const ov = document.getElementById('recentsOverlay');
  if (!ov || !ov.classList.contains('open')) return;
  ov.classList.remove('open');
  ov.setAttribute('aria-hidden', 'true');
  updateRunnerStageVisibility();
}

function renderRecentsCarousel() {
  const track = document.getElementById('recentsTrack');
  if (!track) return;
  const list = getRegularLiveAppsList();
  if (!list.length) {
    closeRecentsCarousel();
    return;
  }

  track.innerHTML = list.map(w => `
    <article class="recent-card" data-rcid="${w.appId}">
      <div class="recent-card-head">
        <span class="recent-card-ico">${w.iconSrc ? `<img src="${w.iconSrc}" alt="">` : IC.defaultApp}</span>
        <span class="recent-card-title">${w.name}</span>
      </div>
      <div class="recent-card-preview" data-rcopen="${w.appId}"></div>
    </article>
  `).join('');

  // Tocar no cartão retoma o app; arrastar o cartão p/ cima encerra o app!
  track.querySelectorAll('.recent-card').forEach(card => {
    const appId = card.dataset.rcid;
    let swipeUp = null;

    card.addEventListener('pointerdown', e => {
      swipeUp = { id: e.pointerId, sx: e.clientX, sy: e.clientY, dy: 0, lockedY: false };
    });
    card.addEventListener('pointermove', e => {
      if (!swipeUp || e.pointerId !== swipeUp.id) return;
      const dx = e.clientX - swipeUp.sx;
      const dy = e.clientY - swipeUp.sy;
      if (!swipeUp.lockedY && Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx) * 1.2 && dy < 0) {
        swipeUp.lockedY = true;
        card.setPointerCapture?.(e.pointerId);
      }
      if (swipeUp.lockedY) {
        swipeUp.dy = Math.min(0, dy);
        card.style.transition = 'none';
        card.style.transform = `translateY(${swipeUp.dy.toFixed(1)}px) scale(${Math.max(0.9, 1 + swipeUp.dy / 900).toFixed(3)})`;
        card.style.opacity = String(Math.max(0.15, 1 + swipeUp.dy / 220).toFixed(2));
      }
    });
    const finishCardGesture = () => {
      if (!swipeUp) return;
      const s = swipeUp;
      swipeUp = null;
      card.style.transition = '';
      if (s.lockedY && s.dy < -64) {
        haptic(12);
        card.style.transform = 'translateY(-360px) scale(0.85)';
        card.style.opacity = '0';
        setTimeout(() => destroyAppWindow(appId), 160);
        return;
      }
      card.style.transform = '';
      card.style.opacity = '';
    };
    card.addEventListener('pointerup', finishCardGesture);
    card.addEventListener('pointercancel', finishCardGesture);
  });

  track.querySelectorAll('[data-rcopen]').forEach(box => {
    box.onclick = () => {
      const targetId = box.dataset.rcopen;
      closeRecentsCarousel();
      openInstalledApp(targetId, null, true);
    };
  });
}

document.getElementById('recentsOverlay')?.addEventListener('click', e => {
  if (e.target.id === 'recentsOverlay' || e.target.id === 'recentsTrack') {
    closeRecentsCarousel();
  }
});

document.getElementById('recentsCloseBtn')?.addEventListener('click', () => {
  haptic(14);
  for (const w of getRegularLiveAppsList()) {
    destroyAppWindow(w.appId);
  }
  closeRecentsCarousel();
  toast('Apps encerrados');
});

function openKaluStore() {
  openInstalledApp('kalu-store');
}
window.openKaluStore = openKaluStore;

// -------------------- PÁGINAS & TRILHO INFERIOR --------------------
function goToPage(index, immediate = false) {
  if (index < 0 || index >= pages.length) return false;
  const currentIdx = pages.findIndex(p => p.id === currentPageId);
  if (index === currentIdx) return false;

  const dir = index > currentIdx ? 1 : -1;
  persistAll();
  hideFloatingBar(true);
  if (resizeState) {
    resizeState = null;
    workspace.classList.remove('drag-active');
  }

  if (immediate || isTransitioningPage) {
    currentPageId = pages[index].id;
    items = pages[index].items;
    persistAll();
    render();
    animateItemsSlideIn(dir);
    renderPageIndicator();
    return true;
  }

  isTransitioningPage = true;
  const leaveCls = dir > 0 ? 'page-leave-next' : 'page-leave-prev';
  const enterCls = dir > 0 ? 'page-enter-next' : 'page-enter-prev';

  itemsEl.classList.remove('page-leave-next', 'page-leave-prev', 'page-enter-next', 'page-enter-prev');
  itemsEl.classList.add(leaveCls);

  setTimeout(() => {
    currentPageId = pages[index].id;
    items = pages[index].items;
    persistAll();
    render();
    renderPageIndicator();

    itemsEl.classList.remove(leaveCls);
    itemsEl.classList.add(enterCls);
    void itemsEl.offsetWidth;
    requestAnimationFrame(() => {
      itemsEl.classList.remove(enterCls);
      isTransitioningPage = false;
    });
  }, 115);
  return true;
}

let barSlide = null;

function initPageBarGestures(wrapEl, barEl) {
  wrapEl.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    wrapEl.setPointerCapture?.(e.pointerId);
    barSlide = { pointerId: e.pointerId, startX: e.clientX, slid: false };
  });

  wrapEl.addEventListener('pointermove', e => {
    if (!barSlide || e.pointerId !== barSlide.pointerId) return;
    const dx = e.clientX - barSlide.startX;

    if (!barSlide.slid && Math.abs(dx) > 6) {
      barSlide.slid = true;
      wrapEl.classList.add('sliding');
      hideFloatingBar(true);
      if (resizeState) exitResizeMode();
    }

    if (barSlide.slid && pages.length > 1) {
      const rect = barEl.getBoundingClientRect();
      const rel = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
      const targetIdx = Math.min(pages.length - 1, Math.floor(rel * pages.length));
      const maxProgress = 100 - (100 / pages.length);
      barEl.style.setProperty('--page-progress', `${(rel * maxProgress).toFixed(1)}%`);
      if (goToPage(targetIdx, true)) haptic(8);
    }
  });

  function finishBarSlide(e) {
    if (!barSlide || e.pointerId !== barSlide.pointerId) return;
    const wasSlid = barSlide.slid;
    barSlide = null;
    wrapEl.classList.remove('sliding');
    renderPageIndicator();

    if (!wasSlid) {
      if (floatingBar.classList.contains('open')) hideFloatingBar();
      else renderPageFloatingIcons(false);
    }
  }

  wrapEl.addEventListener('pointerup', finishBarSlide);
  wrapEl.addEventListener('pointercancel', finishBarSlide);
}

function renderPageIndicator() {
  let wrap = document.getElementById('pageIndicatorWrap');
  let el = document.getElementById('pageIndicator');
  if (!wrap) {
    wrap = document.createElement('div');
    wrap.id = 'pageIndicatorWrap';
    wrap.className = 'page-indicator-wrap';
    el = document.createElement('div');
    el.id = 'pageIndicator';
    el.className = 'page-indicator';
    wrap.append(el);
    document.querySelector('main').append(wrap);
    initPageBarGestures(wrap, el);
  }
  const index = Math.max(0, pages.findIndex(p => p.id === currentPageId));
  const count = Math.min(MAX_PAGES, Math.max(1, pages.length));
  el.style.setProperty('--page-width', `${100 / count}%`);
  if (!barSlide?.slid) {
    el.style.setProperty('--page-progress', `${index * (100 / count)}%`);
  }
}

let blankPressTimer = null, blankPressOpened = false;

workspace.addEventListener('pointerdown', e => {
  if (e.target.closest('.item')) return;
  hideFloatingBar();
  if (resizeState) exitResizeMode();

  pageSwipe = { x: e.clientX, y: e.clientY, t: Date.now(), bounced: false, lockedHorizontal: false };
  blankPressOpened = false;
  clearTimeout(blankPressTimer);
  blankPressTimer = setTimeout(() => {
    if (!pageSwipe || pageSwipe.lockedHorizontal) return;
    blankPressOpened = true;
    haptic(10);
    renderPageFloatingIcons(false);
  }, 460);
}, { passive: true });

document.addEventListener('pointermove', e => {
  if (!pageSwipe || drag) return;
  const dx = e.clientX - pageSwipe.x, dy = e.clientY - pageSwipe.y;
  if (Math.abs(dx) > 8 || Math.abs(dy) > 8) clearTimeout(blankPressTimer);

  if (!blankPressOpened) {
    if (!pageSwipe.lockedHorizontal && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.1) {
      pageSwipe.lockedHorizontal = true;
    }
    if (pageSwipe.lockedHorizontal) {
      const idx = pages.findIndex(p => p.id === currentPageId);
      const res = updateSwipeVisual(dx, idx);
      if (res.blocked && !pageSwipe.bounced && Math.abs(dx) > 24) {
        pageSwipe.bounced = true;
        haptic(10);
      }
    }
  }
}, { passive: true });

function endPageSwipe(e) {
  clearTimeout(blankPressTimer);
  if (!pageSwipe) return;
  const s = pageSwipe;
  pageSwipe = null;

  if (!blankPressOpened && s.lockedHorizontal) {
    const dx = (e && typeof e.clientX === 'number') ? (e.clientX - s.x) : 0;
    const dt = Date.now() - (s.t || Date.now());
    const idx = pages.findIndex(p => p.id === currentPageId);
    finishSwipeVisual(dx, dt, idx);
  } else {
    releaseWorkspaceElastic();
  }
}

document.addEventListener('pointerup', endPageSwipe, { passive: true });
document.addEventListener('pointercancel', endPageSwipe, { passive: true });

document.getElementById('floatScrim')?.addEventListener('pointerdown', e => {
  e.preventDefault();
  e.stopPropagation();
  hideFloatingBar();
});

window.addEventListener('blur', () => {
  if (floatingBar.classList.contains('open')) hideFloatingBar(true);
});

document.addEventListener('pointerdown', e => {
  if (
    !e.target.closest('#floatingBar') &&
    !e.target.closest('#pageIndicatorWrap') &&
    !e.target.closest('#runnerBarWrap') &&
    !e.target.closest('.item')
  ) {
    hideFloatingBar();
    if (resizeState) exitResizeMode();
  }
});

document.addEventListener('pointermove', moveDrag, { passive: false });
document.addEventListener('pointerup', endDrag);
document.addEventListener('pointercancel', endDrag);

// -------------------- CATÁLOGO & GERENCIADOR DE PACOTES DO SUPABASE --------------------
async function refreshInstalledMap() {
  const list = await window.KaluStorage.listInstalledApps().catch(() => []);
  for (const p of list) {
    if (p.appId === 'kalu-store') {
      p.systemUi = false;
      p.widgetsOnly = false;
    }
  }
  storeInstalledMap = new Map(list.map(p => [p.appId, p]));
  window.kaluInstalledCount = list.filter(p => !isHeadlessOrSystemUiPkg(p)).length;
  list.forEach(pkg => {
    if (pkg.iconDataUrl) preloadIconSrc(pkg.iconDataUrl);
    else if (pkg.iconUrl) preloadIconSrc(pkg.iconUrl);
    window.registerPackageWidgets?.(pkg);
  });
}

function ensureAllInstalledAppsOnActiveScreen() {
  for (const pkg of storeInstalledMap.values()) {
    if (pkg && pkg.appId && !isHeadlessOrSystemUiPkg(pkg)) {
      placeAppIconOnWorkspace(pkg);
    }
  }
}

function placeAppIconOnWorkspace(pkg) {
  // Módulos de sistema invisíveis (Perfil, Gaveta de Widgets) e pacotes puros de widgets NUNCA criam ícone 1×1 na grade!
  if (!pkg || !pkg.appId || isHeadlessOrSystemUiPkg(pkg)) return;

  const bestIcon = pkg.iconDataUrl || pkg.iconUrl || '';
  if (bestIcon) preloadIconSrc(bestIcon);

  for (const p of pages) {
    for (const f of (p.items || [])) {
      if (f.type === 'folder' && Array.isArray(f.apps)) {
        const inF = f.apps.find(a => a.appId === pkg.appId);
        if (inF) {
          inF.name = pkg.name || inF.name;
          inF.iconUrl = pkg.iconUrl || inF.iconUrl;
          persistAll();
          render();
          return;
        }
      }
    }
    const existing = (p.items || []).find(it => it.type === 'app' && it.appId === pkg.appId);
    if (existing) {
      const nextName = pkg.name || existing.name;
      const nextIcon = pkg.iconUrl || existing.iconUrl;
      if (existing.name !== nextName || existing.iconUrl !== nextIcon) {
        existing.name = nextName;
        existing.iconUrl = nextIcon;
        persistAll();
      }
      render();
      return;
    }
  }

  let placed = false;
  for (const p of pages) {
    const pItems = p.items || [];
    let fit = null;
    for (let y = 0; y <= ROWS - 1 && !fit; y++) {
      for (let x = 0; x <= COLS - 1 && !fit; x++) {
        const cand = { x, y, w: 1, h: 1 };
        if (!pItems.some(it => overlaps(cand, it))) fit = { x, y };
      }
    }
    if (fit) {
      pItems.push({
        id: 'app-' + pkg.appId + '-' + Date.now(),
        type: 'app',
        appId: pkg.appId,
        w: 1,
        h: 1,
        name: pkg.name || pkg.appId,
        iconUrl: pkg.iconUrl || '',
        x: fit.x,
        y: fit.y
      });
      placed = true;
      break;
    }
  }

  if (!placed && pages.length < MAX_PAGES) {
    pages.push({
      id: 'page-' + Date.now(),
      items: [{
        id: 'app-' + pkg.appId + '-' + Date.now(),
        type: 'app',
        appId: pkg.appId,
        w: 1,
        h: 1,
        name: pkg.name || pkg.appId,
        iconUrl: pkg.iconUrl || '',
        x: 0,
        y: 0
      }]
    });
  }

  items = currentPage().items;
  persistAll();
  render();
  renderPageIndicator();
}

// -------------------- PONTE UNIVERSAL DE APPS (KALU_APP_KV + KALU_BRIDGE_REQ) --------------------
const perAppCloudTimers = new Map();

function canCallerAccessSystemBridge(callerAppId) {
  if (!callerAppId) return false;
  if (callerAppId === 'kalu-store' || SYSTEM_UI_IDS.has(callerAppId)) return true;
  const pkg = storeInstalledMap.get(callerAppId);
  if (!pkg) return false;
  if (pkg.isNative || pkg.systemUi) return true;
  if (Array.isArray(pkg.permissions) && pkg.permissions.includes('system-bridge')) return true;
  return false;
}

function hasLocalAnonymousDraft() {
  const sess = window.KaluStorage.getOrCreateSession();
  if (!sess.isAnonymous) return false;
  // Verifica se há itens além da própria kalu-store ou gavetas de apps salvas localmente
  const bundle = window.KaluStorage.loadWorkspaceBundle();
  for (const ws of Object.values(bundle.workspaces || {})) {
    for (const pg of (ws?.pages || [])) {
      if ((pg?.items || []).some(it => it.appId !== 'kalu-store')) return true;
    }
  }
  const allStates = window.KaluStorage.loadAllAppStates();
  return Object.keys(allStates).some(k => Object.keys(allStates[k] || {}).length > 0);
}

function buildPublicSessionSummary() {
  const sess = window.KaluStorage.getOrCreateSession();
  const appStatesObj = window.KaluStorage.loadAllAppStates();
  const savedScopesCount = Object.keys(appStatesObj).filter(k => Object.keys(appStatesObj[k] || {}).length > 0).length;
  const mediaKv = window.KaluStorage.getAppKVMap(SYSTEM_MEDIA_APP_ID) || {};
  return {
    userId: sess.userId,
    email: sess.email || '',
    codename: sess.codename || 'Operador',
    role: sess.role || 'user',
    isAnonymous: sess.isAnonymous !== false,
    createdAt: sess.createdAt || Date.now(),
    settings: {
      ...(sess.settings || {}),
      haptic: sess.settings?.haptic !== false,
      noise: sess.settings?.noise !== false,
      themeMode: sess.settings?.themeMode || 'dark',
      accentColor: sess.settings?.accentColor || '#c9a66b',
      hideAppNames: !!sess.settings?.hideAppNames,
      showWatermark: sess.settings?.showWatermark !== false,
      bgPreset: sess.settings?.bgPreset || 'obsidian',
      bgDim: sess.settings?.bgDim ?? 36,
      bgBlur: sess.settings?.bgBlur ?? 0,
      birthdate: sess.settings?.birthdate || '',
      gridPresets: sess.settings?.gridPresets || { mobile: 'max', tablet: 'max', notebook: 'max', desktop: 'max' }
    },
    hasCustomWallpaper: !!mediaKv.wallpaperData,
    hasAvatar: !!mediaKv.avatarData,
    version: window.KALU_CONFIG.version,
    kernelVersion: window.KALU_CONFIG.version,
    screenProfile: { ...activeScreen, cols: COLS, rows: ROWS },
    hasLocalDraft: hasLocalAnonymousDraft(),
    pingMs: window.KaluSync?.getLastPingMs?.() || null,
    installedCount: storeInstalledMap.size,
    savedScopesCount
  };
}

window.addEventListener('message', async e => {
  const msg = e?.data;
  if (!msg) return;

  // 1. Salvamento automático 0ms do localStorage/IndexedDB de cada app isolado
  if (msg.type === 'KALU_APP_KV' && msg.appId) {
    const targetApp = String(msg.appId);
    if (msg.op === 'clear') {
      window.KaluStorage.clearAppKV(targetApp, true);
    } else if (msg.op === 'remove') {
      window.KaluStorage.setAppKV(targetApp, msg.k, null, true);
    } else if (msg.k) {
      window.KaluStorage.setAppKV(targetApp, msg.k, msg.v, true);
    }

    refreshWidgetsForAppInPlace(targetApp);

    clearTimeout(perAppCloudTimers.get(targetApp));
    perAppCloudTimers.set(targetApp, setTimeout(() => {
      window.KaluSync?.pushSingleAppState(targetApp).catch(() => {});
    }, 1100));
    return;
  }

  // 2. Barramento KALU_BRIDGE_REQ (Store, Perfil, Gaveta de Widgets, IA, CRM, Baileys)
  if (msg.type === 'KALU_BRIDGE_REQ' && msg.reqId) {
    const reply = (ok, resultOrErr) => {
      try {
        e.source?.postMessage(
          ok
            ? { type: 'KALU_BRIDGE_RES', reqId: msg.reqId, ok: true, result: resultOrErr }
            : { type: 'KALU_BRIDGE_RES', reqId: msg.reqId, ok: false, error: String(resultOrErr?.message || resultOrErr || 'Erro') },
          '*'
        );
      } catch {}
    };

    const act = msg.action;
    const p = msg.payload || {};
    const caller = String(msg.callerAppId || '');

    try {
      if (act === 'toast') {
        if (p.msg) toast(String(p.msg));
        return reply(true, true);
      }
      if (act === 'haptic') {
        haptic(p.ms || 10);
        return reply(true, true);
      }
      if (act === 'wake-lock') {
        const res = await window.setScreenWakeLock?.(!!p.enable);
        return reply(true, !!res);
      }
      if (act === 'go-home') {
        closeInstalledApp();
        return reply(true, true);
      }
      if (act === 'open-app') {
        const destId = String(p.appId || '');
        if (!destId) throw new Error('appId obrigatório');
        setTimeout(() => openInstalledApp(destId, p.params || null), 20);
        return reply(true, true);
      }
      if (act === 'set-badge') {
        const targetId = String(p.appId || caller);
        if (p.badge === null || p.badge === undefined || p.badge === '' || p.badge === 0) {
          appBadgesMap.delete(targetId);
        } else {
          appBadgesMap.set(targetId, String(p.badge).slice(0, 4));
        }
        render();
        return reply(true, true);
      }

      // ---------- AÇÕES DE PERFIL & SISTEMA (kalu-profile) ----------
      if (act === 'get-session') {
        if (!window.KaluSync?.getLastPingMs?.()) {
          await window.KaluSync?.pingCloudLatency?.().catch(() => {});
        }
        return reply(true, buildPublicSessionSummary());
      }
      if (act === 'register-account') {
        if (!canCallerAccessSystemBridge(caller)) throw new Error('Não autorizado');
        await window.KaluSync.registerAccount({
          email: p.email || '',
          password: p.password || '',
          codename: p.codename || 'Operador'
        });
        await window.KaluSync.pushCloudState({ pages, currentPageId, homePageId, updatedAt: Date.now() }, true);
        window.refreshSpecificNativeWidgets?.(null);
        return reply(true, buildPublicSessionSummary());
      }
      if (act === 'get-screen-profile') {
        return reply(true, { ...activeScreen, cols: COLS, rows: ROWS, unit: Math.round(unit || 62) });
      }
      if (act === 'check-login-conflict') {
        return reply(true, { hasLocalDraft: hasLocalAnonymousDraft() });
      }
      if (act === 'login-account') {
        if (!canCallerAccessSystemBridge(caller)) throw new Error('Não autorizado');
        // strategy: 'replace' (Substituir pela nuvem) | 'merge' (Mesclar atual + nuvem) | 'keep' (Manter tela/dados atuais na conta)
        const strategy = p.strategy || 'merge';
        const prevLocalStates = window.KaluStorage.loadAllAppStates();
        const prevLocalBundle = window.KaluStorage.loadWorkspaceBundle();

        await window.KaluSync.loginAccount({
          email: p.email || '',
          password: p.password || ''
        });
        applySystemVisualSettings();

        const cloudBundle = await window.KaluSync.pullCloudState();
        if (!cloudBundle || strategy === 'keep') {
          // 'keep': Mantém o que estava montado neste aparelho e grava por cima na conta!
          await window.KaluSync.pushCloudState({ pages, currentPageId, homePageId, updatedAt: Date.now() }, true);
        } else if (strategy === 'replace') {
          // 'replace': Descarta rascunho local e adota 100% o que está na nuvem
          window.KaluStorage.saveAllAppStates({}, true);
          await applyRemoteCloudBundle(cloudBundle, true, null, 'replace');
        } else {
          // 'merge': Puxa a conta da nuvem, preserva chaves/gavetas locais novas e acrescenta widgets/apps locais extras sem perder nada!
          await applyRemoteCloudBundle(cloudBundle, true, prevLocalStates, 'merge', prevLocalBundle);
        }

        window.refreshSpecificNativeWidgets?.(null);
        return reply(true, buildPublicSessionSummary());
      }
      if (act === 'logout-account') {
        if (!canCallerAccessSystemBridge(caller)) throw new Error('Não autorizado');
        window.KaluStorage.resetToNewAnonymousSession();
        window.refreshSpecificNativeWidgets?.(null);
        return reply(true, buildPublicSessionSummary());
      }
      if (act === 'update-profile') {
        if (!canCallerAccessSystemBridge(caller)) throw new Error('Não autorizado');
        const nextName = String(p.codename || '').trim() || 'Operador';
        window.KaluStorage.saveSession({ codename: nextName });
        await window.KaluSync.syncProfileMetadata();
        window.refreshSpecificNativeWidgets?.(null);
        return reply(true, buildPublicSessionSummary());
      }
      if (act === 'set-system-settings') {
        if (!canCallerAccessSystemBridge(caller)) throw new Error('Não autorizado');
        const cur = window.KaluStorage.getOrCreateSession();
        const nextSettings = {
          ...cur.settings,
          ...(p.settings || {})
        };
        window.KaluStorage.saveSession({ settings: nextSettings });
        applySystemVisualSettings();
        window.KaluSync.syncProfileMetadata().catch(() => {});
        return reply(true, buildPublicSessionSummary());
      }
      if (act === 'set-grid-preset') {
        if (!canCallerAccessSystemBridge(caller)) throw new Error('Não autorizado');
        const targetScreenKey = p.screenKey || activeScreen.key;
        const presetId = p.presetId === 'comfort' ? 'comfort' : 'max';
        const cur = window.KaluStorage.getOrCreateSession();
        const nextGridPresets = {
          ...(cur.settings?.gridPresets || { mobile: 'max', tablet: 'max', notebook: 'max', desktop: 'max' }),
          [targetScreenKey]: presetId
        };
        window.KaluStorage.saveSession({
          settings: { ...cur.settings, gridPresets: nextGridPresets }
        });
        window.KaluSync.syncProfileMetadata().catch(() => {});

        if (targetScreenKey === activeScreen.key) {
          activeScreen = detectScreenProfile();
          COLS = activeScreen.cols;
          ROWS = activeScreen.rows;
          GAP = activeScreen.gap;
          reflowPagesWithOverflow(COLS, ROWS);
          makeGrid();
          measure();
          renderPageIndicator();
          persistAll();
        }
        return reply(true, buildPublicSessionSummary());
      }
      if (act === 'get-profile-media') {
        if (!canCallerAccessSystemBridge(caller)) throw new Error('Não autorizado');
        const kv = window.KaluStorage.getAppKVMap(SYSTEM_MEDIA_APP_ID) || {};
        return reply(true, {
          avatarData: kv.avatarData || '',
          wallpaperData: kv.wallpaperData || ''
        });
      }
      if (act === 'set-profile-media') {
        if (!canCallerAccessSystemBridge(caller)) throw new Error('Não autorizado');
        if (Object.prototype.hasOwnProperty.call(p, 'avatarData')) {
          window.KaluStorage.setAppKV(SYSTEM_MEDIA_APP_ID, 'avatarData', p.avatarData || null, true);
        }
        if (Object.prototype.hasOwnProperty.call(p, 'wallpaperData')) {
          window.KaluStorage.setAppKV(SYSTEM_MEDIA_APP_ID, 'wallpaperData', p.wallpaperData || null, true);
        }
        applySystemVisualSettings();
        window.KaluSync.pushSingleAppState(SYSTEM_MEDIA_APP_ID).catch(() => {});
        return reply(true, buildPublicSessionSummary());
      }
      if (act === 'sync-cloud-now') {
        if (!canCallerAccessSystemBridge(caller)) throw new Error('Não autorizado');
        const ok = await window.KaluSync.pushCloudState({ pages, currentPageId, homePageId, updatedAt: Date.now() }, true);
        await window.KaluSync.pingCloudLatency().catch(() => {});
        return reply(true, { ok, session: buildPublicSessionSummary() });
      }
      if (act === 'refresh-system-cache') {
        if (!canCallerAccessSystemBridge(caller)) throw new Error('Não autorizado');
        const cat = await window.KaluSync.fetchStoreCatalog();
        const { updatedPkgs, removedIds } = await window.KaluSync.syncNativeApps(cat);
        if (removedIds.length) {
          for (const remId of removedIds) await purgeAppEverywhere(remId, true);
        }
        await refreshInstalledMap();
        updatedPkgs.forEach(placeAppIconOnWorkspace);
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.getRegistration();
          await reg?.update();
        }
        setTimeout(() => location.reload(), 250);
        return reply(true, true);
      }
      if (act === 'export-backup') {
        if (!canCallerAccessSystemBridge(caller)) throw new Error('Não autorizado');
        const fullBundle = window.KaluStorage.loadWorkspaceBundle();
        const payload = {
          kaluBackupVersion: 2,
          exportedAt: new Date().toISOString(),
          workspaces: fullBundle.workspaces,
          workspace: { pages, currentPageId, homePageId },
          appStates: window.KaluStorage.loadAllAppStates()
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `kalu-backup-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast('Backup baixado (.json)');
        return reply(true, true);
      }
      if (act === 'import-backup') {
        if (!canCallerAccessSystemBridge(caller)) throw new Error('Não autorizado');
        if (p.data && typeof p.data === 'object') {
          await applyImportedBackupObject(p.data);
          return reply(true, true);
        }
        const backupInput = document.getElementById('kaluBackupInput');
        if (!backupInput) throw new Error('Seletor indisponível');
        const ok = await new Promise(resolve => {
          pendingImportResolve = resolve;
          backupInput.click();
        });
        return reply(true, ok);
      }
      if (act === 'factory-reset') {
        if (!canCallerAccessSystemBridge(caller)) throw new Error('Não autorizado');
        toast('Limpando cache local...');
        await window.KaluStorage.factoryResetLocalDevice();
        setTimeout(() => location.reload(), 220);
        return reply(true, true);
      }

      // ---------- AÇÕES DA GAVETA DE WIDGETS (kalu-widget-picker) ----------
      if (act === 'list-available-widgets') {
        await refreshInstalledMap();
        const defs = (window.WIDGET_DEFINITIONS || []).map(d => {
          const allowed = window.isWidgetAllowedOnScreen ? window.isWidgetAllowedOnScreen(d, activeScreen.key) : true;
          const lim = window.getWidgetSizeLimits ? window.getWidgetSizeLimits(d, activeScreen.key, COLS, ROWS) : { minW: 2, minH: 1, maxW: COLS, maxH: ROWS };
          return {
            widgetId: d.widgetId,
            title: d.title || d.widgetId,
            sourceName: d.sourceName || 'Kalu',
            variant: d.variant || 'card',
            defaultSize: d.defaultSize || '2x2',
            minSize: `${lim.minW}x${lim.minH}`,
            maxSize: `${lim.maxW}x${lim.maxH}`,
            screens: Array.isArray(d.screens) ? d.screens : [],
            allowedOnCurrentScreen: allowed,
            appId: d.appId || ''
          };
        });
        const packs = [];
        for (const pkg of storeInstalledMap.values()) {
          if (pkg.widgetsCode && pkg.widgetsCode.trim()) {
            packs.push({
              appId: pkg.appId,
              name: pkg.name,
              widgetsCode: pkg.widgetsCode,
              widgetsCss: pkg.widgetsCss || '',
              state: window.KaluStorage.getMergedAppState(pkg.appId)
            });
          }
        }
        return reply(true, {
          widgets: defs,
          packages: packs,
          gridUnit: Math.round(unit || 62),
          screenProfile: { ...activeScreen, cols: COLS, rows: ROWS }
        });
      }
      if (act === 'add-widget-to-home') {
        const wid = String(p.widgetId || '');
        if (!wid) throw new Error('widgetId obrigatório');
        const ok = placeWidgetFromPicker(wid, p.size || null);
        return reply(true, ok);
      }

      // ---------- AÇÕES DE CATÁLOGO / STORE / GAVETAS ----------
      if (act === 'get-catalog') {
        if (p.force || !storeCatalog.length) {
          storeCatalog = await window.KaluSync.fetchStoreCatalog();
        }
        return reply(true, storeCatalog);
      }
      if (act === 'list-installed') {
        await refreshInstalledMap();
        const out = [...storeInstalledMap.values()].map(pkg => ({
          appId: pkg.appId,
          name: pkg.name,
          version: pkg.version,
          category: pkg.category,
          tagline: pkg.tagline,
          isNative: !!pkg.isNative,
          systemUi: !!pkg.systemUi,
          widgetsOnly: !!pkg.widgetsOnly,
          iconUrl: pkg.iconDataUrl || pkg.iconUrl || '',
          widgetsCount: window.WIDGET_DEFINITIONS.filter(w => w.appId === pkg.appId).length
        }));
        return reply(true, out);
      }
      if (act === 'install-app') {
        const targetId = String(p.appId || '');
        if (!targetId) throw new Error('appId obrigatório');
        const catItem = p.catalogItem || storeCatalog.find(c => c.appId === targetId) || null;
        const pkg = await window.KaluSync.downloadAppPackage(targetId, catItem);
        await refreshInstalledMap();
        placeAppIconOnWorkspace(pkg);
        refreshWidgetsForAppInPlace(pkg.appId);
        return reply(true, {
          appId: pkg.appId,
          name: pkg.name,
          version: pkg.version,
          systemUi: !!pkg.systemUi,
          widgetsOnly: !!pkg.widgetsOnly
        });
      }
      if (act === 'uninstall-app') {
        const targetId = String(p.appId || '');
        if (!targetId || isProtectedApp(targetId)) throw new Error('App protegido do sistema');
        await purgeAppEverywhere(targetId, false);
        return reply(true, true);
      }
      if (act === 'read-scope') {
        const scope = String(p.scopeAppId || '');
        if (!scope) throw new Error('scopeAppId obrigatório');
        if (scope !== caller && !canCallerAccessSystemBridge(caller)) {
          throw new Error('Permissão system-bridge necessária no manifest.json');
        }
        return reply(true, window.KaluStorage.getMergedAppState(scope));
      }
      if (act === 'write-scope-key') {
        const scope = String(p.scopeAppId || '');
        const key = String(p.key || '');
        if (!scope || !key) throw new Error('scopeAppId e key obrigatórios');
        if (scope !== caller && !canCallerAccessSystemBridge(caller)) {
          throw new Error('Permissão system-bridge necessária no manifest.json');
        }
        const serialized = (p.val === null || p.val === undefined)
          ? null
          : (typeof p.val === 'string' ? p.val : JSON.stringify(p.val));
        window.KaluStorage.setAppKV(scope, key, serialized, false);
        window.KaluSync?.pushSingleAppState(scope).catch(() => {});
        refreshWidgetsForAppInPlace(scope);
        return reply(true, true);
      }

      throw new Error('Ação desconhecida: ' + act);
    } catch (err) {
      reply(false, err);
    }
  }
});

// -------------------- MOTOR DE TEMPO REAL + TRAVA DE GESTO --------------------
let pendingWorkspaceRefresh = false;

function isTypingAnywhere() {
  const checkDoc = doc => {
    try {
      const ae = doc?.activeElement;
      if (!ae) return false;
      const t = ae.tagName;
      return t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT' || ae.isContentEditable;
    } catch {
      return false;
    }
  };
  if (checkDoc(document)) return true;
  for (const w of liveWindows.values()) {
    if (!w.suspended && !w.minimized && w.frameEl?.contentDocument && checkDoc(w.frameEl.contentDocument)) return true;
  }
  return false;
}

function isKaluUserBusy() {
  return !!(drag || resizeState?.activeHandle || pageSwipe || barSlide || isTransitioningPage || isTypingAnywhere());
}

async function flushPendingRealtimeUpdates() {
  if (isKaluUserBusy()) return;

  if (pendingWorkspaceRefresh) {
    pendingWorkspaceRefresh = false;
    await refreshInstalledMap();
    for (const p of pages) {
      p.items = (p.items || []).filter(it => !(it.type !== 'widget' && SYSTEM_UI_IDS.has(it.appId)));
      for (const it of p.items) {
        if (it.type === 'folder' && Array.isArray(it.apps)) {
          it.apps.forEach(a => { const s = resolveBestIconSrc(a); if (s) preloadIconSrc(s); });
        } else {
          const s = resolveBestIconSrc(it);
          if (s) preloadIconSrc(s);
        }
      }
    }
    items = currentPage().items;
    render();
    renderPageIndicator();
  }
}

document.addEventListener('pointerup', () => setTimeout(flushPendingRealtimeUpdates, 90), { passive: true });
document.addEventListener('focusout', () => setTimeout(flushPendingRealtimeUpdates, 120), { passive: true });

window.addEventListener('kalu:cache-changed', async e => {
  const d = e.detail || {};
  if (d.kind === 'package-saved' || d.kind === 'package-removed') {
    await refreshInstalledMap();
    pendingWorkspaceRefresh = true;
    flushPendingRealtimeUpdates();
    document.querySelectorAll('.app-win-frame').forEach(fr => {
      try {
        fr.contentWindow?.postMessage({ type: 'KALU_HOST_EVENT', payload: { kind: d.kind, appId: d.appId } }, '*');
      } catch {}
    });
  } else if (d.kind === 'app-state') {
    if (d.appId === SYSTEM_MEDIA_APP_ID) applySystemVisualSettings();
    refreshWidgetsForAppInPlace(d.appId || null);
  } else if (d.kind === 'workspace' && d.fromBus) {
    const fresh = window.KaluStorage.loadWorkspace(null, activeScreen.key);
    if (fresh && Array.isArray(fresh.pages)) {
      pages = fresh.pages;
      homePageId = fresh.homePageId || pages[0].id;
      currentPageId = pages.some(p => p.id === currentPageId) ? currentPageId : pages[0].id;
      items = (pages.find(p => p.id === currentPageId) || pages[0]).items;
      localUpdatedAt = fresh.updatedAt || Date.now();
      pendingWorkspaceRefresh = true;
      flushPendingRealtimeUpdates();
    }
  }
});

// -------------------- LINHA DOURADA NATIVA NOS APPS (HOME · STORE · RECENTES) --------------------
function renderRunnerFloatingIcons() {
  const wrap = document.getElementById('runnerBarWrap');
  const rect = wrap
    ? wrap.getBoundingClientRect()
    : { left: window.innerWidth / 2 - 40, top: window.innerHeight - 26, width: 80, height: 20 };

  const showStoreBtn = runningAppId !== 'kalu-store' && (storeInstalledMap.has('kalu-store') || storeCatalog.some(c => c.appId === 'kalu-store'));
  const showRecentsBtn = activeScreen.key === 'mobile' && getRegularLiveAppsList().length > 0;
  const html = `
    <button type="button" class="float-icon is-home" data-ract="go-home" aria-label="Voltar ao Kalu">${IC.home}</button>
    ${showStoreBtn ? `<button type="button" class="float-icon" data-ract="go-store" aria-label="Abrir Kalu Store">${IC.store}</button>` : ''}
    ${showRecentsBtn ? `<button type="button" class="float-icon" data-ract="go-recents" aria-label="Apps Abertos">${IC.recents}</button>` : ''}
  `;

  showFloatingButtons(html, rect, false, true, false);

  floatingBar.querySelector('[data-ract="go-home"]').onclick = () => {
    haptic(10);
    closeInstalledApp();
  };

  const stBtn = floatingBar.querySelector('[data-ract="go-store"]');
  if (stBtn) {
    stBtn.onclick = () => {
      haptic(10);
      hideFloatingBar(true);
      openInstalledApp('kalu-store');
    };
  }

  const recBtn = floatingBar.querySelector('[data-ract="go-recents"]');
  if (recBtn) {
    recBtn.onclick = () => {
      haptic(10);
      hideFloatingBar(true);
      openRecentsCarousel();
    };
  }
}

function initRunnerGoldenBar() {
  const wrap = document.getElementById('runnerBarWrap');
  if (!wrap) return;

  let rGesture = null;

  wrap.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    wrap.setPointerCapture?.(e.pointerId);
    wrap.classList.add('pulling');
    const topWin = runningAppId ? liveWindows.get(runningAppId) : null;
    rGesture = {
      id: e.pointerId,
      startY: e.clientY,
      startX: e.clientX,
      swiped: false,
      recentsTriggered: false,
      holdTimer: null,
      winEl: topWin?.winEl || null
    };
  });

  wrap.addEventListener('pointermove', e => {
    if (!rGesture || e.pointerId !== rGesture.id || rGesture.recentsTriggered) return;
    const dy = e.clientY - rGesture.startY;
    if (dy < -8) {
      rGesture.swiped = true;
      hideFloatingBar(true);
      const lift = Math.max(-96, dy * 0.45);
      const sc = Math.max(0.88, 1 + (lift / 720));
      if (rGesture.winEl) {
        rGesture.winEl.style.transition = 'none';
        rGesture.winEl.style.transform = `translate3d(0, ${lift.toFixed(1)}px, 0) scale(${sc.toFixed(3)})`;
        rGesture.winEl.style.opacity = String(Math.max(0.55, 1 + lift / 220).toFixed(2));
      }
      // Puxou pra cima e segurou no Celular -> abre o Carrossel de Recentes igual ao vídeo!
      if (activeScreen.key === 'mobile' && dy < -26 && !rGesture.holdTimer) {
        rGesture.holdTimer = setTimeout(() => {
          if (!rGesture || rGesture.recentsTriggered) return;
          rGesture.recentsTriggered = true;
          wrap.classList.remove('pulling');
          if (rGesture.winEl) {
            rGesture.winEl.style.transition = '';
            rGesture.winEl.style.transform = '';
            rGesture.winEl.style.opacity = '';
          }
          openRecentsCarousel();
        }, 320);
      }
    } else if (rGesture.holdTimer) {
      clearTimeout(rGesture.holdTimer);
      rGesture.holdTimer = null;
    }
  });

  const endRunnerGesture = e => {
    if (!rGesture || e.pointerId !== rGesture.id) return;
    clearTimeout(rGesture.holdTimer);
    const g = rGesture;
    rGesture = null;
    wrap.classList.remove('pulling');

    if (g.recentsTriggered) return;

    const dy = e.clientY - g.startY;
    if (g.swiped && dy < -24) {
      haptic(12);
      if (g.winEl) {
        g.winEl.style.transition = '';
        g.winEl.style.transform = '';
        g.winEl.style.opacity = '';
      }
      closeInstalledApp();
      return;
    }

    if (g.winEl) {
      g.winEl.style.transition = 'transform .2s cubic-bezier(.22, 1, .36, 1), opacity .18s ease';
      g.winEl.style.transform = '';
      g.winEl.style.opacity = '';
      setTimeout(() => { if (g.winEl) g.winEl.style.transition = ''; }, 210);
    }

    if (!g.swiped) {
      haptic(8);
      if (floatingBar.classList.contains('open')) hideFloatingBar();
      else renderRunnerFloatingIcons();
    }
  };

  wrap.addEventListener('pointerup', endRunnerGesture);
  wrap.addEventListener('pointercancel', endRunnerGesture);
}

// -------------------- CONCILIAÇÃO DE DADOS DA NUVEM (kalu_app_data) --------------------
function mergePagesItems(basePages, extraPages) {
  const cloned = JSON.parse(JSON.stringify(basePages && basePages.length ? basePages : [{ id: 'page-1', items: [] }]));
  const existingKeys = new Set();
  for (const pg of cloned) {
    for (const it of (pg.items || [])) {
      if (it.type === 'widget') {
        existingKeys.add(`w:${it.widgetId}:${it.x}:${it.y}`);
      } else if (it.type === 'folder' && Array.isArray(it.apps)) {
        existingKeys.add(`f:${it.apps.map(a => a.appId).sort().join(',')}`);
        it.apps.forEach(a => { if (a?.appId) existingKeys.add(`a:${a.appId}`); });
      } else if (it.appId) {
        existingKeys.add(`a:${it.appId}`);
      }
    }
  }
  const extrasToPlace = [];
  for (const pg of (extraPages || [])) {
    for (const it of (pg.items || [])) {
      if (it.appId === 'kalu-store') continue;
      if (it.type === 'folder' && Array.isArray(it.apps)) {
        const remainingApps = it.apps.filter(a => a?.appId && !existingKeys.has(`a:${a.appId}`));
        if (remainingApps.length >= 2) {
          const fk = `f:${remainingApps.map(a => a.appId).sort().join(',')}`;
          if (!existingKeys.has(fk)) {
            existingKeys.add(fk);
            remainingApps.forEach(a => existingKeys.add(`a:${a.appId}`));
            extrasToPlace.push({ ...JSON.parse(JSON.stringify(it)), apps: remainingApps, w: 1, h: 1 });
          }
        } else if (remainingApps.length === 1) {
          const only = remainingApps[0];
          existingKeys.add(`a:${only.appId}`);
          extrasToPlace.push({
            id: 'app-' + only.appId + '-' + Date.now(),
            type: 'app',
            appId: only.appId,
            name: only.name || only.appId,
            iconUrl: only.iconUrl || '',
            w: 1, h: 1, x: 0, y: 0
          });
        }
        continue;
      }
      const k = it.type === 'widget' ? `w:${it.widgetId}:${it.x}:${it.y}` : `a:${it.appId}`;
      if (!existingKeys.has(k)) {
        existingKeys.add(k);
        extrasToPlace.push(JSON.parse(JSON.stringify(it)));
      }
    }
  }
  if (extrasToPlace.length && cloned.length < MAX_PAGES) {
    cloned.push({
      id: 'page-merged-' + Date.now(),
      items: extrasToPlace.slice(0, COLS * ROWS).map((it, idx) => ({
        ...it,
        x: idx % COLS,
        y: Math.min(ROWS - 1, Math.floor(idx / COLS)),
        w: it.type === 'widget' ? Math.min(COLS, it.w || 2) : 1,
        h: it.type === 'widget' ? Math.min(ROWS, it.h || 2) : 1
      }))
    });
  }
  return cloned;
}

async function applyRemoteCloudBundle(cloudBundle, forceAdopt = false, fallbackLocalStates = null, strategy = 'merge', prevLocalBundle = null) {
  if (!cloudBundle) return;
  const { workspaceRow, appRows } = cloudBundle;

  const remoteSeenApps = new Set();
  for (const row of (appRows || [])) {
    const aId = row.app_id;
    const rData = row.data;
    if (!aId || !rData || typeof rData.kv !== 'object') continue;
    remoteSeenApps.add(aId);
    const remoteTs = Number(rData.clientUpdatedAt || (row.updated_at ? Date.parse(row.updated_at) : 0));
    const localTs = window.KaluStorage.getAppUpdatedAt(aId);

    if (strategy === 'merge' && fallbackLocalStates && fallbackLocalStates[aId]) {
      // Mescla chaves locais com as chaves da nuvem sem perder dados novos!
      const mergedKv = { ...fallbackLocalStates[aId], ...rData.kv };
      window.KaluStorage.replaceSingleAppKVMap(aId, mergedKv, Math.max(remoteTs, Date.now()), true);
      await window.KaluSync.pushSingleAppState(aId, mergedKv).catch(() => {});
      if (aId === SYSTEM_MEDIA_APP_ID) applySystemVisualSettings();
      refreshWidgetsForAppInPlace(aId);
    } else if (forceAdopt || !localTs || remoteTs > localTs + 1200) {
      window.KaluStorage.replaceSingleAppKVMap(aId, rData.kv, remoteTs, true);
      if (aId === SYSTEM_MEDIA_APP_ID) applySystemVisualSettings();
      refreshWidgetsForAppInPlace(aId);
    }
  }

  if (strategy !== 'replace' && fallbackLocalStates && typeof fallbackLocalStates === 'object') {
    for (const [aId, kvObj] of Object.entries(fallbackLocalStates)) {
      if (!remoteSeenApps.has(aId) && kvObj && Object.keys(kvObj).length > 0) {
        window.KaluStorage.replaceSingleAppKVMap(aId, kvObj, Date.now(), true);
        await window.KaluSync.pushSingleAppState(aId, kvObj).catch(() => {});
      }
    }
  }

  const cData = workspaceRow?.data;
  const cloudTs = Number(cData?.clientUpdatedAt || (workspaceRow?.updated_at ? Date.parse(workspaceRow.updated_at) : 0));
  const isFreshDefault = pages.length === 1 && pages[0].items.length <= 1 && !localUpdatedAt;

  if (cData && (forceAdopt || isFreshDefault || cloudTs > localUpdatedAt + 1500)) {
    if (Array.isArray(cData.installed)) {
      for (const rem of cData.installed) {
        if (rem?.appId && !storeInstalledMap.has(rem.appId)) {
          try { await window.KaluSync.downloadAppPackage(rem.appId, rem); } catch {}
        }
      }
      await refreshInstalledMap();
    }

    // Reconstrói o mapa de telas independentes (mobile, tablet, notebook, desktop) sem misturar uma com a outra!
    const remoteWorkspaces = (cData.workspaces && typeof cData.workspaces === 'object')
      ? { ...cData.workspaces }
      : (Array.isArray(cData.pages) ? { mobile: { pages: cData.pages, currentPageId: cData.currentPageId, homePageId: cData.homePageId } } : {});

    for (const [sKey, wsObj] of Object.entries(remoteWorkspaces)) {
      if (wsObj && Array.isArray(wsObj.pages)) {
        wsObj.pages = wsObj.pages.map(p => ({
          ...p,
          items: (p.items || []).filter(it => !(it.type !== 'widget' && SYSTEM_UI_IDS.has(it.appId)))
        }));
      }
    }

    if (strategy === 'merge' && prevLocalBundle?.workspaces) {
      for (const [sKey, locWs] of Object.entries(prevLocalBundle.workspaces)) {
        if (!locWs?.pages?.length) continue;
        if (!remoteWorkspaces[sKey]?.pages?.length) {
          remoteWorkspaces[sKey] = locWs;
        } else {
          remoteWorkspaces[sKey].pages = mergePagesItems(remoteWorkspaces[sKey].pages, locWs.pages);
        }
      }
    }

    // Se a tela atual (ex: Notebook ou iPad 9) ainda não tinha layout salvo na nuvem, nasce 100% LIMPA p/ você montar do zero!
    const targetWs = remoteWorkspaces[activeScreen.key] || {
      pages: [{ id: 'page-1', items: [] }],
      currentPageId: 'page-1',
      homePageId: 'page-1'
    };

    pages = targetWs.pages.length ? targetWs.pages : [{ id: 'page-1', items: [] }];
    homePageId = targetWs.homePageId || pages[0].id;
    currentPageId = pages.some(p => p.id === homePageId) ? homePageId : pages[0].id;
    items = (pages.find(p => p.id === currentPageId) || pages[0]).items;

    ensureEssentialIconsOnActiveScreen();
    ensureAllInstalledAppsOnActiveScreen();
    remoteWorkspaces[activeScreen.key] = { pages, currentPageId, homePageId, updatedAt: cloudTs || Date.now() };

    localUpdatedAt = window.KaluStorage.saveWorkspace(
      { workspaces: remoteWorkspaces, pages, currentPageId, homePageId },
      cloudTs || Date.now(),
      true,
      activeScreen.key
    );
    if (strategy === 'merge') {
      window.KaluSync.pushCloudState({ pages, currentPageId, homePageId, updatedAt: Date.now() }, false).catch(() => {});
    }
    cleanupEmptyPages();
    pendingWorkspaceRefresh = true;
    flushPendingRealtimeUpdates();
  } else if (!workspaceRow && localUpdatedAt > 0) {
    window.KaluSync.pushCloudState({ pages, currentPageId, homePageId, updatedAt: localUpdatedAt }, true).catch(() => {});
  }
}

async function bootKaluCloudAndStore() {
  await window.KaluStorage.hydrateAppStatesFromDB();
  await refreshInstalledMap();
  ensureEssentialIconsOnActiveScreen();
  ensureAllInstalledAppsOnActiveScreen();
  render();

  try {
    const installedList = [...storeInstalledMap.values()];
    const changed = await window.KaluSync.backfillMissingIconsAndWidgets(installedList);
    if (changed) {
      await refreshInstalledMap();
      render();
      refreshWidgetsForAppInPlace(null);
    }
  } catch {}

  try {
    const cloudBundle = await window.KaluSync.pullCloudState();
    if (cloudBundle) {
      await applyRemoteCloudBundle(cloudBundle, false, null);
    } else {
      await window.KaluSync.pushCloudState({ pages, currentPageId, homePageId, updatedAt: localUpdatedAt || Date.now() }, true);
    }
  } catch {}

  window.KaluSync.startRealtimeEngine({
    isOverlayOpen: () => !!runningAppId,
    onCatalogSynced: async (catalog, updatedPkgs, removedIds) => {
      storeCatalog = catalog;
      if (Array.isArray(removedIds) && removedIds.length) {
        for (const remId of removedIds) await purgeAppEverywhere(remId, true);
      }
      if (!catalog.some(c => c.appId === 'kalu-store') && !storeInstalledMap.has('kalu-store')) {
        for (const p of pages) {
          p.items = (p.items || []).filter(it => it.appId !== 'kalu-store');
        }
        items = currentPage().items;
      }
      await refreshInstalledMap();
      ensureAllInstalledAppsOnActiveScreen();
      if (Array.isArray(updatedPkgs) && updatedPkgs.length) {
        updatedPkgs.forEach(placeAppIconOnWorkspace);
      }
      pendingWorkspaceRefresh = true;
      flushPendingRealtimeUpdates();
    },
    onCloudSynced: async (cloudBundle) => {
      await applyRemoteCloudBundle(cloudBundle, false, null);
    }
  });
}

initRunnerGoldenBar();

window.addEventListener('resize', measure);
window.addEventListener('orientationchange', () => setTimeout(measure, 80));
window.addEventListener('online', () => window.refreshSpecificNativeWidgets?.(null));
window.addEventListener('offline', () => window.refreshSpecificNativeWidgets?.(null));

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistration().then(reg => reg?.update()).catch(() => {});
}

cleanupEmptyPages();
makeGrid();
measure();
render();
renderPageIndicator();

bootKaluCloudAndStore();

// --- Kalu Sleek Single-Line PWA Install Strip (No Card) ---
(() => {
  let deferredInstallPrompt = null;
  const DISMISS_KEY = 'kalu_pwa_strip_dismissed_at';

  function isStandaloneMode() {
    return window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator.standalone === true;
  }

  function showInstallStrip() {
    if (!deferredInstallPrompt || isStandaloneMode()) return;
    if (document.getElementById('kalu-install-strip')) return;
    const lastDismiss = Number(localStorage.getItem(DISMISS_KEY) || 0);
    if (Date.now() - lastDismiss < 1000 * 60 * 60 * 12) return;

    const strip = document.createElement('div');
    strip.id = 'kalu-install-strip';
    strip.setAttribute('role', 'region');
    strip.setAttribute('aria-label', 'Instalar Kalu');
    strip.style.cssText = [
      'position:fixed',
      'left:50%',
      'bottom:14px',
      'transform:translateX(-50%)',
      'z-index:99999',
      'display:inline-flex',
      'align-items:center',
      'gap:8px',
      'padding:6px 8px 6px 8px',
      'border-radius:999px',
      'background:rgba(12,14,13,0.92)',
      'backdrop-filter:blur(10px)',
      '-webkit-backdrop-filter:blur(10px)',
      'border:1px solid rgba(212,175,55,0.35)',
      'box-shadow:0 8px 24px rgba(0,0,0,0.45)',
      'color:#f3f4f6',
      'font-family:system-ui,-apple-system,sans-serif',
      'font-size:12px',
      'white-space:nowrap',
      'width:max-content',
      'max-width:94vw'
    ].join(';');

    strip.innerHTML = `
      <img src="icons/icon.png" alt="Kalu" style="width:22px;height:22px;border-radius:999px;object-fit:cover;flex-shrink:0;">
      <span style="font-weight:600;color:#f5e6b3;letter-spacing:0.01em;">Kalu OS</span>
      <span style="opacity:0.45;">·</span>
      <span style="opacity:0.85;">Modo app</span>
      <button id="kalu-strip-install-btn" type="button" style="margin-left:2px;padding:4px 10px;border:1px solid rgba(212,175,55,0.55);border-radius:999px;background:rgba(212,175,55,0.16);color:#f5e6b3;font-weight:700;font-size:11px;cursor:pointer;line-height:1.2;">Instalar</button>
      <button id="kalu-strip-close-btn" type="button" aria-label="Fechar" style="padding:2px 5px;border:none;background:transparent;color:rgba(243,244,246,0.55);font-size:14px;cursor:pointer;line-height:1;">×</button>
    `;

    document.body.appendChild(strip);

    strip.querySelector('#kalu-strip-install-btn')?.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      try { await deferredInstallPrompt.userChoice; } catch {}
      deferredInstallPrompt = null;
      strip.remove();
    });

    strip.querySelector('#kalu-strip-close-btn')?.addEventListener('click', () => {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
      strip.remove();
    });
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    setTimeout(showInstallStrip, 1200);
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    document.getElementById('kalu-install-strip')?.remove();
  });
})();
