// ============================================================
// KALU SYSTEM APPS v1.2.0 — ECOSSISTEMA 100% SUPABASE
// ============================================================
const SYSTEM_APPS = [];

function getSystemApp(appId) {
  return SYSTEM_APPS.find(a => a.appId === appId) || null;
}

window.SYSTEM_APPS = SYSTEM_APPS;
window.getSystemApp = getSystemApp;
