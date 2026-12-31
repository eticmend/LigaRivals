(function () {
  const SETTINGS_KEY = 'lr_settings_v1';
  const PRIZES_KEY = 'lr_prizes_v1';
  const FRIENDS_KEY = 'lr_friends_v1';
  const CREATION_REQS_KEY = 'lr_creation_requests_v1';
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

  function loadCreationRequests() {
    try {
      const list = JSON.parse(localStorage.getItem(CREATION_REQS_KEY) || '[]');
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  function saveCreationRequests(list) {
    localStorage.setItem(CREATION_REQS_KEY, JSON.stringify(list));
  }

  function loadPrizes() {
    try {
      const saved = JSON.parse(localStorage.getItem(PRIZES_KEY) || 'null');
      return Array.isArray(saved)
        ? saved
        : [
            { id: '1', owner: 'ALL', title: 'Учасник New Year 2027', desc: 'Зимовий сезон Liga Rivals', badge: '2027' },
            { id: '2', owner: 'ALL', title: 'Перші кроки', desc: 'Створено профіль на платформі', badge: 'PRO' }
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

  function isAdminUser() {
    const btn = document.getElementById('adminTabBtn');
    return Boolean(btn && !btn.classList.contains('hidden'));
  }

  function getCurrentIdentity() {
    const nick = (document.getElementById('navNick')?.textContent || '').trim().toLowerCase();
    const profNick = (document.getElementById('profNickInput')?.value || '').trim().toLowerCase();
    return new Set([nick, profNick].filter(Boolean));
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

    for (let i = 0; i < 24; i++) {
      const f = document.createElement('div');
      f.className = 'snowflake';
      f.textContent = '❄';
      f.style.left = Math.random() * 100 + 'vw';
      f.style.fontSize = (10 + Math.random() * 9) + 'px';
      f.style.animationDuration = (6 + Math.random() * 7) + 's';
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
        renderCreationRequestsUI();
      } else if (activeTab === 'tournaments') {
        window.loadTournaments?.();
        renderCreationRequestsUI();
      } else if (activeTab === 'leaderboard') {
        window.loadLeaderboard?.();
      } else if (activeTab === 'friends') {
        renderFriends();
      } else if (activeTab === 'profile') {
        renderProfileTab();
      } else if (activeTab === 'admin' && isAdminUser()) {
        window.loadAdminPanel?.();
        renderAdminCreationRequests();
        renderAdminPrizes();
      }
    }, 10000);
  }

  // --- ЗАЯВКИ НА СТВОРЕННЯ КОМАНД ТА ТУРНІРІВ ---
  window.submitTeamCreationRequest = async function submitTeamCreationRequest() {
    const sb = window.sb;
    if (!sb) return;
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return showExtrasMsg('teamMsg', 'Спочатку увійди в акаунт.', 'error');

    const name = document.getElementById('teamName')?.value.trim();
    const tag = document.getElementById('teamTag')?.value.trim().toUpperCase();
    const team_type = document.getElementById('teamType')?.value || 'esports';
    const max_size = parseInt(document.getElementById('teamMaxSize')?.value, 10) || 5;
    if (!name || !tag) return showExtrasMsg('teamMsg', 'Введи назву і тег команди.', 'error');

    const reqs = loadCreationRequests();
    reqs.unshift({
      id: 'req_' + Date.now(),
      kind: 'team',
      status: 'pending',
      user_id: session.user.id,
      user_email: session.user.email || '',
      created_at: new Date().toISOString(),
      payload: { name, tag, team_type, max_size }
    });
    saveCreationRequests(reqs);

    showExtrasMsg('teamMsg', 'Заявку на створення команди надіслано адміну!', 'ok');
    renderCreationRequestsUI();
    renderAdminCreationRequests();
  };

  window.submitTournamentCreationRequest = async function submitTournamentCreationRequest() {
    const sb = window.sb;
    if (!sb) return;
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return showExtrasMsg('tourMsg', 'Спочатку увійди в акаунт.', 'error');

    const name = document.getElementById('tourName')?.value.trim();
    const format = document.getElementById('tourFormat')?.value || '5v5';
    const max_teams = parseInt(document.getElementById('tourMax')?.value, 10) || 8;
    if (!name) return showExtrasMsg('tourMsg', 'Введи назву турніру.', 'error');

    const reqs = loadCreationRequests();
    reqs.unshift({
      id: 'req_' + Date.now(),
      kind: 'tournament',
      status: 'pending',
      user_id: session.user.id,
      user_email: session.user.email || '',
      created_at: new Date().toISOString(),
      payload: { name, format, max_teams }
    });
    saveCreationRequests(reqs);

    showExtrasMsg('tourMsg', 'Заявку на створення турніру надіслано адміну!', 'ok');
    renderCreationRequestsUI();
    renderAdminCreationRequests();
  };

  window.approveCreationRequest = async function approveCreationRequest(reqId) {
    if (!isAdminUser()) return;
    const sb = window.sb;
    const reqs = loadCreationRequests();
    const req = reqs.find(r => r.id === reqId);
    if (!req) return;

    if (req.kind === 'team') {
      const invite_code = Math.random().toString(36).substring(2, 8).toUpperCase();
      const { data: team, error } = await sb.from('teams').insert({
        name: req.payload.name,
        tag: req.payload.tag,
        team_type: req.payload.team_type,
        max_size: req.payload.max_size,
        captain_id: req.user_id,
        invite_code
      }).select().single();
      if (error) return showExtrasMsg('adminMsg', 'Помилка створення команди: ' + error.message, 'error');
      await sb.from('team_members').insert({ team_id: team.id, user_id: req.user_id });
      window.loadTeams?.();
    } else if (req.kind === 'tournament') {
      const { error } = await sb.from('tournaments').insert({
        name: req.payload.name,
        format: req.payload.format,
        max_teams: req.payload.max_teams,
        created_by: req.user_id,
        status: 'open'
      });
      if (error) return showExtrasMsg('adminMsg', 'Помилка створення турніру: ' + error.message, 'error');
      window.loadTournaments?.();
    }

    req.status = 'approved';
    saveCreationRequests(reqs);
    showExtrasMsg('adminMsg', 'Заявку схвалено та створено в базі!', 'ok');
    renderCreationRequestsUI();
    renderAdminCreationRequests();
  };

  window.rejectCreationRequest = function rejectCreationRequest(reqId) {
    if (!isAdminUser()) return;
    saveCreationRequests(loadCreationRequests().map(r => (r.id === reqId ? { ...r, status: 'rejected' } : r)));
    showExtrasMsg('adminMsg', 'Заявку відхилено.', 'ok');
    renderCreationRequestsUI();
    renderAdminCreationRequests();
  };

  function renderCreationRequestsUI() {
    const reqs = loadCreationRequests();
    const teamBox = document.getElementById('teamCreationReqsList');
    if (teamBox) {
      const tReqs = reqs.filter(r => r.kind === 'team');
      teamBox.innerHTML = tReqs.length
        ? tReqs.map(r => `
            <div class="list-item">
              <div>
                <span class="pill ${r.status === 'approved' ? 'live' : ''}">${esc(r.status.toUpperCase())}</span>
                <b>[${esc(r.payload.tag)}] ${esc(r.payload.name)}</b>
                <span class="sub">(${esc(r.payload.team_type)}, до ${esc(r.payload.max_size)})</span>
              </div>
              <span class="sub">${esc(r.user_email || '')}</span>
            </div>
          `).join('')
        : '<div class="sub">Заявок на створення команд ще немає.</div>';
    }

    const tourBox = document.getElementById('tourCreationReqsList');
    if (tourBox) {
      const trReqs = reqs.filter(r => r.kind === 'tournament');
      tourBox.innerHTML = trReqs.length
        ? trReqs.map(r => `
            <div class="list-item">
              <div>
                <span class="pill ${r.status === 'approved' ? 'live' : ''}">${esc(r.status.toUpperCase())}</span>
                <b>${esc(r.payload.name)}</b>
                <span class="sub">(${esc(r.payload.format)}, макс. ${esc(r.payload.max_teams)})</span>
              </div>
              <span class="sub">${esc(r.user_email || '')}</span>
            </div>
          `).join('')
        : '<div class="sub">Заявок на створення турнірів ще немає.</div>';
    }
  }

  function renderAdminCreationRequests() {
    const box = document.getElementById('adminCreationReqsList');
    if (!box) return;
    const pending = loadCreationRequests().filter(r => r.status === 'pending');
    if (!pending.length) {
      box.innerHTML = '<div class="sub">Немає нових заявок на створення.</div>';
      return;
    }

    box.innerHTML = pending.map(r => `
      <div class="list-item">
        <div>
          <span class="pill esports">${r.kind === 'team' ? 'КОМАНДА' : 'ТУРНІР'}</span>
          <b>${r.kind === 'team' ? `[${esc(r.payload.tag)}] ${esc(r.payload.name)}` : esc(r.payload.name)}</b>
          <div class="sub" style="margin:2px 0 0;">Від: ${esc(r.user_email || r.user_id)}</div>
        </div>
        <div class="row" style="gap:6px;">
          <button class="sm success" onclick="approveCreationRequest('${esc(r.id)}')">Схвалити</button>
          <button class="sm danger" onclick="rejectCreationRequest('${esc(r.id)}')">Відхилити</button>
        </div>
      </div>
    `).join('');
  }

  // --- ДРУЗІ ---
  function renderFriends() {
    const el = document.getElementById('friendsList');
    if (!el) return;
    const list = loadFriends();
    if (!list.length) {
      el.innerHTML = '<div class="sub">Список порожній. Додай першого друга вище.</div>';
      return;
    }
    el.innerHTML = list.map(f => `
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
    `).join('');
  }

  window.addFriend = function addFriend() {
    const nickEl = document.getElementById('friendNickInput');
    const rbxEl = document.getElementById('friendRobloxInput');
    const nick = nickEl?.value.trim();
    const roblox = rbxEl?.value.trim() || '';
    if (!nick) return showExtrasMsg('friendsMsg', 'Вкажи нік друга.', 'error');

    const list = loadFriends();
    list.unshift({ id: String(Date.now()), nick, roblox, online: true });
    saveFriends(list);
    if (nickEl) nickEl.value = '';
    if (rbxEl) rbxEl.value = '';
    showExtrasMsg('friendsMsg', `Додано ${nick} у друзі!`, 'ok');
    renderFriends();
  };

  window.toggleFriendStatus = function toggleFriendStatus(id) {
    saveFriends(loadFriends().map(f => (f.id === id ? { ...f, online: !f.online } : f)));
    renderFriends();
  };

  window.removeFriend = function removeFriend(id) {
    saveFriends(loadFriends().filter(f => f.id !== id));
    renderFriends();
  };

  // --- ПРОФІЛЬ І НАГОРОДИ (З АДМІН-ПАНЕЛІ) ---
  window.adminAddPrize = function adminAddPrize() {
    if (!isAdminUser()) return;

    const ownerEl = document.getElementById('adminPrizeOwnerInput');
    const badgeEl = document.getElementById('adminPrizeBadgeInput');
    const titleEl = document.getElementById('adminPrizeTitleInput');
    const descEl = document.getElementById('adminPrizeDescInput');

    const owner = (ownerEl?.value || 'ALL').trim() || 'ALL';
    const badge = (badgeEl?.value || 'ПРИЗ').trim() || 'ПРИЗ';
    const title = (titleEl?.value || '').trim();
    const desc = (descEl?.value || '').trim();

    if (!title) return showExtrasMsg('adminPrizeMsg', 'Вкажи назву нагороди.', 'error');

    const list = loadPrizes();
    list.unshift({ id: String(Date.now()), owner, badge, title, desc });
    savePrizes(list);

    if (ownerEl) ownerEl.value = '';
    if (badgeEl) badgeEl.value = '';
    if (titleEl) titleEl.value = '';
    if (descEl) descEl.value = '';

    showExtrasMsg('adminPrizeMsg', `Нагороду видано (${owner})!`, 'ok');
    renderAdminPrizes();
    renderPrizes();
  };

  window.deletePrize = function deletePrize(id) {
    savePrizes(loadPrizes().filter(p => p.id !== id));
    renderAdminPrizes();
    renderPrizes();
  };

  function renderAdminPrizes() {
    const box = document.getElementById('adminPrizesList');
    if (!box) return;
    const list = loadPrizes();
    if (!list.length) {
      box.innerHTML = '<div class="sub">Виданих нагород ще немає.</div>';
      return;
    }

    box.innerHTML = list.map(p => `
      <div class="list-item">
        <div>
          <span class="pill live">${esc(p.badge || 'ПРИЗ')}</span>
          <b>${esc(p.title)}</b>
          <span class="sub">• Кому: ${esc(p.owner || 'ALL')}</span>
          ${p.desc ? `<div class="sub" style="margin:2px 0 0;">${esc(p.desc)}</div>` : ''}
        </div>
        <button class="sm danger" type="button" onclick="deletePrize('${esc(p.id)}')">Видалити</button>
      </div>
    `).join('');
  }

  function renderPrizes() {
    const el = document.getElementById('profPrizesList');
    if (!el) return;

    const admin = isAdminUser();
    const ids = getCurrentIdentity();
    const all = loadPrizes();

    const list = admin
      ? all
      : all.filter(p => {
          const owner = (p.owner || 'ALL').trim().toLowerCase();
          return owner === 'all' || owner === '*' || ids.has(owner);
        });

    if (!list.length) {
      el.innerHTML = '<div class="sub">Нагород поки немає.</div>';
      return;
    }

    el.innerHTML = list.map(p => `
      <div class="stat-box" style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
        <div>
          <span class="pill live" style="margin-bottom:6px;">${esc(p.badge || 'ПРИЗ')}</span>
          <div style="font-weight:800;font-size:0.98rem;">${esc(p.title)}</div>
          <div class="sub" style="margin:2px 0 0;">${esc(p.desc || '')}</div>
          <div class="sub" style="margin:4px 0 0;font-size:0.78rem;">Для: ${esc(p.owner || 'ALL')}</div>
        </div>
        ${admin ? `<button class="sm danger" type="button" onclick="deletePrize('${esc(p.id)}')">✕</button>` : ''}
      </div>
    `).join('');
  }

  async function renderProfileTab() {
    const sb = window.sb;
    if (!sb) return;
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return;

    const { data: prof } = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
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

    const { data: { session } } = await sb.auth.getSession();
    if (!session) return;

    const { error } = await sb.from('profiles').update({ nick, roblox }).eq('id', session.user.id);
    if (error) return showExtrasMsg('profMsg', error.message, 'error');

    const navNick = document.getElementById('navNick');
    if (navNick) navNick.textContent = nick;
    showExtrasMsg('profMsg', 'Профіль збережено!', 'ok');
  };

  // --- НАЛАШТУВАННЯ ---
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
      if (name === 'teams') renderCreationRequestsUI();
      if (name === 'tournaments') renderCreationRequestsUI();
      if (name === 'friends') renderFriends();
      if (name === 'profile') renderProfileTab();
      if (name === 'admin') {
        renderAdminCreationRequests();
        renderAdminPrizes();
      }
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
    renderCreationRequestsUI();
    renderAdminCreationRequests();
    renderAdminPrizes();
    renderPrizes();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
