// ============================================================
// KALU ICONS — SVGS GEOMÉTRICOS SOB MEDIDA (ZERO TEXTO)
// ============================================================
const KALU_ICONS = {
  profile: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="8.2" r="3.6"/>
    <path d="M5.2 19.4c1.3-3.1 3.8-4.7 6.8-4.7s5.5 1.6 6.8 4.7"/>
  </svg>`,

  addWidget: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/>
    <rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/>
    <rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/>
    <line x1="17" y1="13.8" x2="17" y2="20.2"/>
    <line x1="13.8" y1="17" x2="20.2" y2="17"/>
  </svg>`,

  addPage: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="4" y="3.5" width="16" height="17" rx="2.4" stroke-dasharray="3.2 2.2"/>
    <line x1="12" y1="8.5" x2="12" y2="15.5"/>
    <line x1="8.5" y1="12" x2="15.5" y2="12"/>
  </svg>`,

  setHome: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 11.4L12 4.3l8 7.1"/>
    <path d="M6.8 10.2V19a1.2 1.2 0 0 0 1.2 1.2h4.2"/>
    <circle cx="17.2" cy="16.2" r="3.1"/>
    <circle class="pin-core" cx="17.2" cy="16.2" r="1.2"/>
  </svg>`,

  trash: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4.5 7h15"/>
    <path d="M9.5 7V4.8h5V7"/>
    <path d="M6.8 7l.9 12.2a1.4 1.4 0 0 0 1.4 1.3h5.8a1.4 1.4 0 0 0 1.4-1.3L17.2 7"/>
    <line x1="10.2" y1="10.8" x2="10.5" y2="16.5"/>
    <line x1="13.8" y1="10.8" x2="13.5" y2="16.5"/>
  </svg>`,

  check: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <polyline points="4.5 12.5 9.8 17.8 19.5 6.8"/>
  </svg>`,

  close: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <line x1="6.5" y1="6.5" x2="17.5" y2="17.5"/>
    <line x1="17.5" y1="6.5" x2="6.5" y2="17.5"/>
  </svg>`,

  plus: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <line x1="12" y1="5" x2="12" y2="19"/>
    <line x1="5" y1="12" x2="19" y2="12"/>
  </svg>`,

  copy: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="8.5" y="8.5" width="11" height="11" rx="2.2"/>
    <path d="M5.5 15.5h-1a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
  </svg>`,

  upload: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 19.5v-11"/>
    <polyline points="7.5 12.5 12 8 16.5 12.5"/>
    <line x1="5" y1="4.5" x2="19" y2="4.5"/>
  </svg>`,

  download: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 4.5v11"/>
    <polyline points="7.5 11.5 12 16 16.5 11.5"/>
    <line x1="5" y1="19.5" x2="19" y2="19.5"/>
  </svg>`,

  reload: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/>
    <polyline points="19.5 4.5 19.5 9.5 14.5 9.5"/>
  </svg>`,

  play: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <polygon points="7.5 5.2 19 12 7.5 18.8 7.5 5.2" fill="currentColor" stroke="none"/>
  </svg>`,

  pause: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="7" y="5.5" width="3.5" height="13" rx="1" fill="currentColor" stroke="none"/>
    <rect x="13.5" y="5.5" width="3.5" height="13" rx="1" fill="currentColor" stroke="none"/>
  </svg>`,

  search: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="11" cy="11" r="6.8"/>
    <line x1="20" y1="20" x2="15.8" y2="15.8"/>
  </svg>`,

  back: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <polyline points="14.5 5.5 8 12 14.5 18.5"/>
  </svg>`,

  cloud: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M6.5 18.5h11a4 4 0 0 0 .7-7.94A5.5 5.5 0 0 0 7.4 9.2 3.8 3.8 0 0 0 6.5 18.5z"/>
  </svg>`,

  home: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 11.4L12 4.3l8 7.1"/>
    <path d="M6.8 10.2V19a1.2 1.2 0 0 0 1.2 1.2h8a1.2 1.2 0 0 0 1.2-1.2v-8.8"/>
  </svg>`,

  store: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M5 8.5h14l-1.2 11a1.5 1.5 0 0 1-1.5 1.3H7.7a1.5 1.5 0 0 1-1.5-1.3L5 8.5z"/>
    <path d="M9 8.5V6.8a3 3 0 0 1 6 0v1.7"/>
  </svg>`,

  shield: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 3.5L5 6.5v5.3c0 4.5 3 8.5 7 9.9 4-1.4 7-5.4 7-9.9V6.5L12 3.5z"/>
  </svg>`,

  logout: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M10 4.5H6.2A1.7 1.7 0 0 0 4.5 6.2v11.6a1.7 1.7 0 0 0 1.7 1.7H10"/>
    <polyline points="14.5 8 19.5 12 14.5 16"/>
    <line x1="9.5" y1="12" x2="19.5" y2="12"/>
  </svg>`,

  recents: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="6.5" y="4.5" width="12.5" height="15" rx="2.5"/>
    <path d="M4 7.5v9.5a2.2 2.2 0 0 0 2.2 2.2"/>
  </svg>`,

  minus: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <line x1="6" y1="12" x2="18" y2="12"/>
  </svg>`,

  expandDiag: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <polygon points="8 6 18 6 18 16 8 6" fill="currentColor" stroke="none"/>
    <polygon points="16 18 6 18 6 8 16 18" fill="currentColor" stroke="none"/>
  </svg>`,

  defaultApp: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="4.5" y="4.5" width="15" height="15" rx="4"/>
    <circle cx="12" cy="12" r="2.6"/>
  </svg>`
};

KALU_ICONS.deletePage = KALU_ICONS.trash;
KALU_ICONS.remove = KALU_ICONS.close;

window.KALU_ICONS = KALU_ICONS;
