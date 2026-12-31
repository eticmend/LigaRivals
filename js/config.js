/* ============================================
   LIGA RIVALS — CONFIG & CONSTANTS
   ============================================ */

window.LR_CONFIG = {
    appName: 'Liga Rivals',
    version: '2027.1-ny-neon',
    season: 'New Year 2027',
    defaultElo: 500,
    maxChatMessageLength: 300,
    storageKeys: {
        session: 'lr_session_v1',
        prizes: 'lr_prizes_v1',
        settings: 'lr_settings_v1',
        adminFlag: 'lr_is_admin',
        friends: 'lr_friends_v1',
        party: 'lr_party_v1'
    },
    supabase: {
        url: 'https://pwqljsuobtjytoflbezm.supabase.co',
        anonKey: 'sb_publishable_Vrhh5Z8nLKTAQU04mAz92w_RSWwJLr4'
    },
    adminNicks: ['eticmend']
};

window.LR_UTILS = {
    escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },
    isSafeUrl(url) {
        if (!url) return false;
        try {
            const parsed = new URL(url);
            return parsed.protocol === 'https:' || parsed.protocol === 'http:';
        } catch {
            return false;
        }
    },
    loadJSON(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            return raw ? JSON.parse(raw) : fallback;
        } catch {
            return fallback;
        }
    },
    saveJSON(key, value) {
        localStorage.setItem(key, JSON.stringify(value));
    }
};

(function initSupabaseClient() {
    const { url, anonKey } = window.LR_CONFIG.supabase;
    if (window.supabase && typeof window.supabase.createClient === 'function' && url && anonKey) {
        window.supabaseClient = window.supabase.createClient(url, anonKey);
    } else {
        window.supabaseClient = null;
    }
})();
