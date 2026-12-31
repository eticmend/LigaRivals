(function () {
  const SETTINGS_KEY = 'lr_settings_v1';
  const PRIZES_KEY = 'lr_prizes_v1';
  const FRIENDS_KEY = 'lr_friends_v1';
  const ELO_STEPS = [500, 600, 750, 900, 1050, 1200, 1350, 1530, 1750, 2000];

  const THEMES = {
    dark: { '--accent': '#ff5500', '--accent-hover': '#ff6a22' },
    ny2027: { '--accent': '#38bdf8', '--accent-hover': '#7dd3fc' },
    cyber: { '--accent': '#00f0ff', '--accent-hover': '#6bf8ff' }
  };

  let activeTab = 'play';
  let refreshTimer = null;

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function loadSettings() {
    try {
      return {
        theme: 'dark',
        snow: true,
        autoRefresh: true,
        ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')
      };
    } catch {
      return { theme: 'dark', snow: true, autoRefresh: true };
    }
  }

  function saveSettings(s) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  }

  function loadPrizes() {
    try {
      const saved = JSON.parse(localStorage.getItem(PRIZES_KEY) || 'null');
      return Array.isArray(saved)
        ? saved
        : [
            { id: '1', title: 'Учасник New Year 2027', desc: 'Зимовий сезон Liga Rivals', badge: '2027' },
            { id: '2', title: 'Перші кроки', desc: 'Створено профіль на платформі', badge: 'PRO' }
          ];
    } catch {
      return [];
    }
  }

  function savePrizes(list) {
    localStorage.setItem(PRIZES_KEY, JSON.stringify(list));
  }

  function loadFriends() {
    try {
      const saved = JSON.parse(localStorage.getItem(FRIENDS_KEY) || '[]');
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  }

  function saveFriends(list) {
    localStorage.setItem(FRIENDS_KEY, JSON.stringify(list));
  }

  function showExtrasMsg(id, text, type = 'ok') {
    const el = document.getElementById(id);
    if (!el) return;
    el.className = 'msg ' + type;
    el.textContent = text;
  }

  function applyTheme(theme) {
    const vars = THEMES[theme] || THEMES.dark;
    Object.entries(vars).forEach(([k, v]) => {
      document.documentElement.style.setProperty(k, v);
    });
  }

  function applySnow(enabled) {
    document.querySelector('.snow-container')?.remove();
    if (!enabled) return;

    const box = document.createElement('div');
    box.className = 'snow-container';

    for (let i = 0; i < 18; i++) {
      const f = document.createElement('div');
      f.className = 'snowflake';
      f.textContent = '❄';
      f.style.left = Math.random() * 100 + 'vw';
      f.style.fontSize = (10 + Math.random() * 8) + 'px';
      f.style.animationDuration = (7 + Math.random() * 6) + 's';
      f.style.animationDelay = (Math.random() * 5) + 's';
      box.appendChild(f);
    }

    document.body.appendChild(box);
  }

  function applyAutoRefresh(enabled) {
    clearInterval(refreshTimer);
    if (!enabled) return;

    refreshTimer = setInterval(() => {
      if (document.hidden) return;
      if (activeTab === 'teams') {
        window.loadTeams?.();
        window.loadRequests?.();
      } else if (activeTab === 'tournaments') {
        window.loadTournaments?.();
      } else if (activeTab === 'leaderboard') {
        window.loadLeaderboard?.();
      } else if (activeTab === 'friends') {
        renderFriends();
      } else if (activeTab === 'admin') {
        const btn = document.getElementById('adminTabBtn');
        if (btn && !btn.classList.contains('hidden')) window.loadAdminPanel?.();
      }
    }, 10000);
  }

  function renderFriends() {
    const el = document.getElementById('friendsList');
    if (!el) return;

    const list = loadFriends();
    if (!list.length) {
      el.innerHTML = '<div class="sub">Список порожній. Додай першого друга вище.</div>';
      return;
    }

    el.innerHTML = list
      .map(
        f => `
      <div class="list-item">
        <div>
          <span class="pill ${f.online ? 'live' : ''}">${f.online ? 'ONLINE' : 'OFFLINE'}</span>
          <b>${esc(f.nick)}</b>
          ${f.roblox ? `<span class="sub" style="margin-left:6px;">${esc(f.roblox)}</span>` : ''}
        </div>
        <div class="row" style="gap:6px;">
          <button class="sm secondary" onclick="toggleFriendStatus('${esc(f.id)}')">Статус</button>
          <button class="sm danger" onclick="removeFriend('${esc(f.id)}')">Видалити</button>
        </div>
      </div>
    `
      )
      .join('');
  }

  window.addFriend = function addFriend() {
    const nickEl = document.getElementById('friendNickInput');
    const rbxEl = document.getElementById('friendRobloxInput');
    const nick = nickEl?.value.trim();
    const roblox = rbxEl?.value.trim() || '';
    if (!nick) return showExtrasMsg('friendsMsg', 'Вкажи нік друга.', 'error');

    const list = loadFriends();
    list.unshift({
      id: String(Date.now()),
      nick,
      roblox,
      online: true
    });
    saveFriends(list);

    if (nickEl) nickEl.value = '';
    if (rbxEl) rbxEl.value = '';
    showExtrasMsg('friendsMsg', `Додано ${nick} у друзі!`, 'ok');
    renderFriends();
  };

  window.toggleFriendStatus = function toggleFriendStatus(id) {
    const list = loadFriends().map(f => (f.id === id ? { ...f, online: !f.online } : f));
    saveFriends(list);
    renderFriends();
  };

  window.removeFriend = function removeFriend(id) {
    const list = loadFriends().filter(f => f.id !== id);
    saveFriends(list);
    renderFriends();
  };

  function renderPrizes() {
    const el = document.getElementById('profPrizesList');
    const adminWrap = document.getElementById('adminPrizeFormWrap');
    if (!el) return;

    const isAdmin = !document.getElementById('adminTabBtn')?.classList.contains('hidden');
    adminWrap?.classList.toggle('hidden', !isAdmin);

    const list = loadPrizes();
    if (!list.length) {
      el.innerHTML = '<div class="sub">Нагород поки немає.</div>';
      return;
    }

    el.innerHTML = list
      .map(
        p => `
      <div class="stat-box" style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
        <div>
          <span class="pill live" style="margin-bottom:6px;">${esc(p.badge || 'ПРИЗ')}</span>
          <div style="font-weight:800;font-size:0.98rem;">${esc(p.title)}</div>
          <div class="sub" style="margin:2px 0 0;">${esc(p.desc || '')}</div>
        </div>
        ${isAdmin ? `<button class="sm danger" onclick="deletePrize('${esc(p.id)}')">✕</button>` : ''}
      </div>
    `
      )
      .join('');
  }

  async function renderProfileTab() {
    const sb = window.sb;
    if (!sb) return;

    const {
      data: { session }
    } = await sb.auth.getSession();
    if (!session) return;

    const { data: prof } = await sb
      .from('profiles')
      .select('*')
      .eq('id', session.user.id)
      .maybeSingle();

    if (prof) {
      const wins = prof.wins || 0;
      const losses = prof.losses || 0;
      const total = wins + losses;
      const wr = total > 0 ? Math.round((wins / total) * 100) : 0;
      const elo = prof.elo ?? 500;
      const nextTarget = ELO_STEPS.find(x => x > elo);

      const nickIn = document.getElementById('profNickInput');
      const rbxIn = document.getElementById('profRobloxInput');
      if (nickIn) nickIn.value = prof.nick || '';
      if (rbxIn) rbxIn.value = prof.roblox || '';

      const wrEl = document.getElementById('profWr');
      const mEl = document.getElementById('profMatches');
      const nEl = document.getElementById('profNextLvl');
      if (wrEl) wrEl.textContent = `${wr}%`;
      if (mEl) mEl.textContent = `${total}`;
      if (nEl) nEl.textContent = nextTarget ? `+${nextTarget - elo} ELO` : 'MAX';
    }

    renderPrizes();
  }

  window.saveProfile = async function saveProfile() {
    const sb = window.sb;
    if (!sb) return;

    const nick = document.getElementById('profNickInput')?.value.trim();
    const roblox = document.getElementById('profRobloxInput')?.value.trim() || '';
    if (!nick) return showExtrasMsg('profMsg', 'Вкажи нікнейм.', 'error');

    const {
      data: { session }
    } = await sb.auth.getSession();
    if (!session) return;

    const { error } = await sb
      .from('profiles')
      .update({ nick, roblox })
      .eq('id', session.user.id);
    if (error) return showExtrasMsg('profMsg', error.message, 'error');

    const navNick = document.getElementById('navNick');
    if (navNick) navNick.textContent = nick;
    showExtrasMsg('profMsg', 'Профіль збережено!', 'ok');
  };

  window.addPrize = function addPrize() {
    const titleInput = document.getElementById('prizeTitleInput');
    const descInput = document.getElementById('prizeDescInput');
    const title = titleInput?.value.trim();
    const desc = descInput?.value.trim() || '';
    if (!title) return showExtrasMsg('prizeMsg', 'Вкажи назву нагороди.', 'error');

    const list = loadPrizes();
    list.unshift({ id: String(Date.now()), title, desc, badge: 'ПРИЗ' });
    savePrizes(list);

    if (titleInput) titleInput.value = '';
    if (descInput) descInput.value = '';
    showExtrasMsg('prizeMsg', 'Нагороду додано!', 'ok');
    renderPrizes();
  };

  window.deletePrize = function deletePrize(id) {
    const list = loadPrizes().filter(p => p.id !== id);
    savePrizes(list);
    renderPrizes();
  };

  window.toggleSetting = function toggleSetting(key, value) {
    const s = loadSettings();
    s[key] = key === 'theme' ? String(value || 'dark') : Boolean(value);
    saveSettings(s);

    if (key === 'theme') applyTheme(s.theme);
    if (key === 'snow') applySnow(s.snow);
    if (key === 'autoRefresh') applyAutoRefresh(s.autoRefresh);
    showExtrasMsg('settingsMsg', 'Налаштування збережено.', 'ok');
  };

  function wrapSwitchTab() {
    const orig = window.switchTab;
    if (typeof orig !== 'function' || orig._lrWrapped) return;

    const wrapped = function (name, btn) {
      activeTab = name;
      orig(name, btn);
      ['friends', 'profile', 'settings'].forEach(t => {
        const el = document.getElementById('tab-' + t);
        if (el) el.classList.toggle('hidden', t !== name);
      });
      if (name === 'friends') renderFriends();
      if (name === 'profile') renderProfileTab();
    };
    wrapped._lrWrapped = true;
    window.switchTab = wrapped;
  }

  function boot() {
    wrapSwitchTab();
    const s = loadSettings();

    const themeSel = document.getElementById('setTheme');
    const snowCb = document.getElementById('setSnow');
    const arCb = document.getElementById('setAutoRefresh');

    if (themeSel) themeSel.value = s.theme;
    if (snowCb) snowCb.checked = s.snow;
    if (arCb) arCb.checked = s.autoRefresh;

    applyTheme(s.theme);
    applySnow(s.snow);
    applyAutoRefresh(s.autoRefresh);
    renderFriends();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
