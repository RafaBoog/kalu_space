// ============================================================
// KALU CONFIG v1.4.4 — 4 TELAS × 2 GRADES, TEMAS & MULTITAREFA
// ============================================================
const KALU_CONFIG = {
  appName: 'Kalu',
  version: '1.4.4',
  grid: {
    cols: 5,
    rows: 9,
    gap: 7,
    maxPages: 12
  },
  screens: {
    mobile: {
      id: 'mobile',
      label: 'Celular',
      gap: 7,
      presets: {
        comfort: { id: 'comfort', label: '4×6', cols: 4, rows: 6 },
        max:     { id: 'max',     label: '5×9', cols: 5, rows: 9 }
      }
    },
    tablet: {
      id: 'tablet',
      label: 'iPad',
      gap: 10,
      presets: {
        comfort: { id: 'comfort', label: '6×5', cols: 6, rows: 5, portraitCols: 5, portraitRows: 6 },
        max:     { id: 'max',     label: '8×6', cols: 8, rows: 6, portraitCols: 6, portraitRows: 8 }
      }
    },
    notebook: {
      id: 'notebook',
      label: 'Notebook',
      gap: 10,
      presets: {
        comfort: { id: 'comfort', label: '10×6', cols: 10, rows: 6 },
        max:     { id: 'max',     label: '12×7', cols: 12, rows: 7 }
      }
    },
    desktop: {
      id: 'desktop',
      label: 'Monitor',
      gap: 11,
      presets: {
        comfort: { id: 'comfort', label: '14×7', cols: 14, rows: 7 },
        max:     { id: 'max',     label: '16×8', cols: 16, rows: 8 }
      }
    }
  },
  assets: {
    brandIcon: 'icons/icon.png'
  },
  supabase: {
    url: 'https://ehjmubyrgdymfsivkxym.supabase.co',
    anonKey: 'sb_publishable_lCegUxHUKeSC0jhFeigk0g_N-Qzdt6u',
    appsBucket: 'kalu-apps',
    storeTable: 'kalu_store',
    profilesTable: 'kalu_profiles',
    appDataTable: 'kalu_app_data'
  }
};

try { localStorage.removeItem('kalu_supa_override'); } catch {}

function applyKaluThemeAssets() {
  const { brandIcon } = KALU_CONFIG.assets;
  document.documentElement.style.setProperty('--brand-icon-url', `url('${brandIcon}')`);

  let fav = document.querySelector('link[rel="icon"]');
  if (!fav) {
    fav = document.createElement('link');
    fav.rel = 'icon';
    fav.type = 'image/png';
    document.head.append(fav);
  }
  fav.href = brandIcon;

  let apple = document.querySelector('link[rel="apple-touch-icon"]');
  if (!apple) {
    apple = document.createElement('link');
    apple.rel = 'apple-touch-icon';
    document.head.append(apple);
  }
  apple.href = brandIcon;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', applyKaluThemeAssets);
} else {
  applyKaluThemeAssets();
}

window.KALU_CONFIG = KALU_CONFIG;
