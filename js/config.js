const SUPABASE_URL = 'https://pwqljsuobtjytoflbezm.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_Vrhh5Z8nLKTAQU04mAz92w_RSWwJLr4';
const ADMIN_EMAIL = 'ekonorm1337@gmail.com';
const START_ELO = 500;
const MAPS = ['Arena', 'Station', 'Docks', 'Crossroads', 'Construction'];

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Глобальний стан
let currentUser = null;
let currentProfile = null;
let isAdmin = false;
let inQueue = false;
let activeMatch = null;
let queueTimer = null;
let activeTab = 'play';
let myTeamIds = new Set();
let realtimeChannel = null;

function getLevel(elo) {
    if (elo >= 2000) return 10;
    if (elo >= 1750) return 9;
    if (elo >= 1530) return 8;
    if (elo >= 1350) return 7;
    if (elo >= 1200) return 6;
    if (elo >= 1050) return 5;
    if (elo >= 900) return 4;
    if (elo >= 750) return 3;
    if (elo >= 600) return 2;
    return 1;
}

function lvlClass(lvl) {
    if (lvl >= 8) return 'lvl lvl-high';
    if (lvl >= 5) return 'lvl lvl-mid';
    return 'lvl';
}

function getWinrate(w, l) {
    const total = (w || 0) + (l || 0);
    return total ? Math.round(((w || 0) / total) * 100) : 0;
}

function showMsg(id, text, type = 'ok') {
    const el = document.getElementById(id);
    if (!el) return;
    el.className = 'msg ' + type;
    el.textContent = text;
}

function copyCode(code) {
    navigator.clipboard?.writeText(code);
    showMsg('teamMsg', `Код ${code} скопійовано!`, 'ok');
}

function updateProfileUI() {
    const elo = currentProfile?.elo ?? START_ELO;
    const lvl = getLevel(elo);
    const wins = currentProfile?.wins || 0;
    const losses = currentProfile?.losses || 0;

    document.getElementById('navNick').textContent = currentProfile?.nick || currentUser?.email || '—';
    document.getElementById('navElo').textContent = elo;
    const lvlEl = document.getElementById('navLvl');
    lvlEl.textContent = lvl;
    lvlEl.className = lvlClass(lvl);

    document.getElementById('statElo').textContent = elo;
    document.getElementById('statLvl').textContent = lvl;
    document.getElementById('statWL').textContent = `${wins} / ${losses}`;
    document.getElementById('statWr').textContent = `${getWinrate(wins, losses)}%`;
}

function updateTeamBtnText() {
    const t = document.getElementById('teamType').value;
    document.getElementById('btnCreateTeam').textContent =
        (t === 'esports' && !isAdmin) ? 'Надіслати запит на ESPORTS команду' : 'Створити команду / паті';
}

function updateTourBtnText() {
    const btn = document.getElementById('btnCreateTour');
    if (btn) btn.textContent = isAdmin ? 'Створити турнір' : 'Надіслати запит на турнір';
}
