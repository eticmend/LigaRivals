(function () {
  const cfg = window.LR_CONFIG || {};
  const ADMIN_EMAIL = (cfg.ADMIN_EMAIL || 'ekonorm1337@gmail.com').toLowerCase();
  const START_ELO = cfg.START_ELO ?? 500;
  const MAPS = Array.isArray(cfg.MAPS)
    ? cfg.MAPS
    : ['Arena', 'Station', 'Docks', 'Crossroads', 'Construction'];
  const sb = window.sb;

  let currentUser = null;
  let currentProfile = null;
  let isAdmin = false;
  let inQueue = false;
  let activeMatch = null;
  let queueTimer = null;

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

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

  function showMsg(id, text, type = 'ok') {
    const el = document.getElementById(id);
    if (!el) return;
    el.className = 'msg ' + type;
    el.textContent = text;
  }

  function updateProfileUI() {
    const elo = currentProfile?.elo ?? START_ELO;
    const lvl = getLevel(elo);
    const wins = currentProfile?.wins || 0;
    const losses = currentProfile?.losses || 0;

    const navNick = document.getElementById('navNick');
    const navElo = document.getElementById('navElo');
    const navLvl = document.getElementById('navLvl');
    if (navNick) navNick.textContent = currentProfile?.nick || currentUser?.email || '—';
    if (navElo) navElo.textContent = elo;
    if (navLvl) {
      navLvl.textContent = lvl;
      navLvl.className = lvlClass(lvl);
    }

    const statElo = document.getElementById('statElo');
    const statLvl = document.getElementById('statLvl');
    const statWL = document.getElementById('statWL');
    if (statElo) statElo.textContent = elo;
    if (statLvl) statLvl.textContent = lvl;
    if (statWL) statWL.textContent = `${wins} / ${losses}`;
  }

  function switchTab(name, btn) {
    ['play', 'teams', 'tournaments', 'leaderboard', 'friends', 'profile', 'settings', 'admin'].forEach(t => {
      const el = document.getElementById('tab-' + t);
      if (el) el.classList.toggle('hidden', t !== name);
    });
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');

    if (name === 'teams') { loadTeams(); loadRequests(); }
    if (name === 'tournaments') loadTournaments();
    if (name === 'leaderboard') loadLeaderboard();
    if (name === 'admin' && isAdmin) loadAdminPanel();
  }

  async function register() {
    const email = document.getElementById('email')?.value.trim();
    const password = document.getElementById('password')?.value || '';
    const nick = document.getElementById('nick')?.value.trim() || email?.split('@')[0] || 'Player';
    const roblox = document.getElementById('roblox')?.value.trim() || '';

    if (!sb?.auth) return showMsg('authMsg', 'Supabase клієнт не ініціалізований.', 'error');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || '') || password.length < 6) {
      return showMsg('authMsg', 'Введи коректний email і пароль (6+ символів).', 'error');
    }

    try {
      const { data, error } = await sb.auth.signUp({
        email,
        password,
        options: { data: { nick, roblox } }
      });
      if (error) return showMsg('authMsg', error.message, 'error');

      if (data.user) {
        const role = email.toLowerCase() === ADMIN_EMAIL ? 'admin' : 'user';
        await sb.from('profiles').upsert({
          id: data.user.id,
          nick,
          roblox,
          email,
          role,
          elo: START_ELO,
          wins: 0,
          losses: 0
        });
      }

      if (!data.session) {
        return showMsg('authMsg', 'Акаунт створено. Підтвердь email у пошті та увійди.', 'ok');
      }

      showMsg('authMsg', 'Реєстрація успішна! Стартовий рейтинг: 500 ELO.', 'ok');
      await initSession();
    } catch (err) {
      showMsg('authMsg', 'Помилка реєстрації: ' + (err?.message || err), 'error');
    }
  }

  async function login() {
    const email = document.getElementById('email')?.value.trim();
    const password = document.getElementById('password')?.value || '';

    if (!sb?.auth) return showMsg('authMsg', 'Supabase клієнт не ініціалізований.', 'error');
    if (!email || !password) return showMsg('authMsg', 'Введи email і пароль.', 'error');

    try {
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error) return showMsg('authMsg', 'Помилка входу: ' + error.message, 'error');
      if (!data?.session) {
        return showMsg('authMsg', 'Сесію не створено (перевір підтвердження пошти).', 'error');
      }
      await initSession();
    } catch (err) {
      showMsg('authMsg', 'Критична помилка входу: ' + (err?.message || err), 'error');
    }
  }

  async function logout() {
    clearInterval(queueTimer);
    if (sb?.auth) await sb.auth.signOut();
    location.reload();
  }

  async function initSession() {
    const authSec = document.getElementById('authSection');
    const appSec = document.getElementById('appSection');
    const userBar = document.getElementById('userBar');

    if (!sb?.auth) {
      authSec?.classList.remove('hidden');
      appSec?.classList.add('hidden');
      userBar?.classList.add('hidden');
      return showMsg('authMsg', 'Немає підключення до Supabase.', 'error');
    }

    const { data: { session }, error } = await sb.auth.getSession();
    if (error || !session) {
      authSec?.classList.remove('hidden');
      appSec?.classList.add('hidden');
      userBar?.classList.add('hidden');
      return;
    }

    currentUser = session.user;
    let { data: prof } = await sb.from('profiles').select('*').eq('id', currentUser.id).maybeSingle();
    const shouldBeAdmin = (currentUser.email || '').toLowerCase() === ADMIN_EMAIL;

    if (!prof) {
      const meta = currentUser.user_metadata || {};
      const { data: created } = await sb.from('profiles').upsert({
        id: currentUser.id,
        nick: meta.nick || currentUser.email.split('@')[0],
        roblox: meta.roblox || '',
        email: currentUser.email,
        role: shouldBeAdmin ? 'admin' : 'user',
        elo: START_ELO,
        wins: 0,
        losses: 0
      }).select().single();
      prof = created;
    } else if (shouldBeAdmin && prof.role !== 'admin') {
      await sb.from('profiles').update({ role: 'admin', email: currentUser.email }).eq('id', currentUser.id);
      prof.role = 'admin';
    }

    currentProfile = prof || { nick: currentUser.email, elo: START_ELO, wins: 0, losses: 0, role: 'user' };
    isAdmin = shouldBeAdmin || currentProfile.role === 'admin';

    updateProfileUI();
    document.getElementById('navRoleBadge')?.classList.toggle('hidden', !isAdmin);
    document.getElementById('adminTabBtn')?.classList.toggle('hidden', !isAdmin);
    authSec?.classList.add('hidden');
    appSec?.classList.remove('hidden');
    userBar?.classList.remove('hidden');
  }

  async function toggleQueue() {
    if (!currentUser) return;
    const btn = document.getElementById('btnQueue');
    const status = document.getElementById('queueStatus');
    const mode = document.getElementById('queueMode')?.value || '1v1';
    const needed = parseInt(mode[0], 10) * 2;

    if (!inQueue) {
      const { error } = await sb.from('queue').upsert({
        user_id: currentUser.id,
        mode,
        elo: currentProfile.elo ?? START_ELO
      });
      if (error) return showMsg('playMsg', error.message, 'error');
      inQueue = true;
      if (btn) { btn.textContent = 'Вийти з черги'; btn.classList.add('secondary'); }
      if (status) { status.textContent = `Пошук ${mode}...`; status.classList.add('live'); }
      showMsg('playMsg', `Ти в черзі ${mode}. Потрібно ${needed} гравців.`, 'ok');
      queueTimer = setInterval(() => checkMatch(mode, needed), 2500);
    } else {
      await sb.from('queue').delete().eq('user_id', currentUser.id);
      inQueue = false;
      clearInterval(queueTimer);
      if (btn) { btn.textContent = 'Знайти матч'; btn.classList.remove('secondary'); }
      if (status) { status.textContent = 'Не в черзі'; status.classList.remove('live'); }
    }
  }

  async function checkMatch(mode, needed) {
    const { data: q } = await sb.from('queue').select('*').eq('mode', mode);
    if (q && q.length >= needed) {
      clearInterval(queueTimer);
      inQueue = false;
      await sb.from('queue').delete().eq('user_id', currentUser.id);
      activeMatch = { id: Math.floor(1000 + Math.random() * 9000), mode, banned: [], picked: null };
      renderMatch(q.length);
    }
  }

  function renderMatch(count) {
    document.getElementById('matchCard')?.classList.remove('hidden');
    const idEl = document.getElementById('matchIdLabel');
    const plEl = document.getElementById('matchPlayers');
    const pool = document.getElementById('mapPool');
    if (idEl) idEl.textContent = `${activeMatch.mode} #${activeMatch.id}`;
    if (plEl) plEl.textContent = `Зібрано ${count} гравців. Баніть карти до останньої!`;
    if (!pool) return;

    pool.innerHTML = '';
    MAPS.forEach(m => {
      const div = document.createElement('div');
      div.className = 'map-card';
      if (activeMatch.banned.includes(m)) div.classList.add('banned');
      if (activeMatch.picked === m) div.classList.add('picked');
      div.textContent = m;
      div.onclick = () => banMap(m);
      pool.appendChild(div);
    });
  }

  function banMap(m) {
    if (!activeMatch || activeMatch.picked || activeMatch.banned.includes(m)) return;
    activeMatch.banned.push(m);
    const rem = MAPS.filter(x => !activeMatch.banned.includes(x));
    if (rem.length === 1) activeMatch.picked = rem[0];
    renderMatch(parseInt(activeMatch.mode[0], 10) * 2);
  }

  async function finishMatch(won) {
    if (!currentUser) return;
    const delta = won ? 25 : -20;
    const newElo = Math.max(100, (currentProfile.elo ?? START_ELO) + delta);
    const wins = (currentProfile.wins || 0) + (won ? 1 : 0);
    const losses = (currentProfile.losses || 0) + (won ? 0 : 1);

    await sb.from('profiles').update({ elo: newElo, wins, losses }).eq('id', currentUser.id);
    currentProfile = { ...currentProfile, elo: newElo, wins, losses };
    activeMatch = null;
    updateProfileUI();

    document.getElementById('matchCard')?.classList.add('hidden');
    const btn = document.getElementById('btnQueue');
    const status = document.getElementById('queueStatus');
    if (btn) { btn.textContent = 'Знайти матч'; btn.classList.remove('secondary'); }
    if (status) { status.textContent = 'Не в черзі'; status.classList.remove('live'); }
    showMsg('playMsg', won ? `Перемога! +25 ELO (${newElo})` : `Поразка. -20 ELO (${newElo})`, won ? 'ok' : 'error');
  }

  async function createTeam() {
    if (!currentUser) return;
    const name = document.getElementById('teamName')?.value.trim();
    const tag = document.getElementById('teamTag')?.value.trim().toUpperCase();
    const team_type = document.getElementById('teamType')?.value || 'esports';
    const max_size = parseInt(document.getElementById('teamMaxSize')?.value, 10) || 5;
    if (!name || !tag) return showMsg('teamMsg', 'Введи назву і тег.', 'error');

    const invite_code = Math.random().toString(36).substring(2, 8).toUpperCase();
    const { data: team, error } = await sb.from('teams').insert({
      name, tag, team_type, max_size, captain_id: currentUser.id, invite_code
    }).select().single();
    if (error) return showMsg('teamMsg', error.message, 'error');

    await sb.from('team_members').insert({ team_id: team.id, user_id: currentUser.id });
    showMsg('teamMsg', `Створено! Інвайт-код: ${invite_code}`, 'ok');
    loadTeams();
  }

  async function requestJoinTeam() {
    if (!currentUser) return;
    const code = document.getElementById('joinCode')?.value.trim().toUpperCase();
    if (!code) return showMsg('teamMsg', 'Введи код команди.', 'error');
    const { data: team, error } = await sb.from('teams').select('*').eq('invite_code', code).single();
    if (error || !team) return showMsg('teamMsg', 'Команду не знайдено.', 'error');

    const { error: e2 } = await sb.from('team_requests').upsert(
      { team_id: team.id, user_id: currentUser.id, status: 'pending' },
      { onConflict: 'team_id,user_id' }
    );
    if (e2) return showMsg('teamMsg', 'Помилка заявки: ' + e2.message, 'error');
    showMsg('teamMsg', `Заявку надіслано в [${team.tag}] ${team.name}!`, 'ok');
    loadRequests();
  }

  async function loadRequests() {
    const el = document.getElementById('requestsList');
    if (!el || !currentUser) return;
    const { data: reqs, error } = await sb.from('team_requests').select('*').eq('status', 'pending');
    if (error) { el.textContent = 'Помилка заявок: ' + error.message; return; }
    if (!reqs?.length) { el.textContent = 'Немає активних заявок.'; return; }

    const [{ data: teams }, { data: profiles }] = await Promise.all([
      sb.from('teams').select('*'),
      sb.from('profiles').select('id, nick, elo')
    ]);
    const teamMap = Object.fromEntries((teams || []).map(t => [t.id, t]));
    const profMap = Object.fromEntries((profiles || []).map(p => [p.id, p]));
    const visible = reqs.filter(r => {
      const t = teamMap[r.team_id];
      return t && (isAdmin || t.captain_id === currentUser.id);
    });
    if (!visible.length) { el.textContent = 'Немає заявок до твоїх команд.'; return; }

    el.innerHTML = visible.map(r => {
      const t = teamMap[r.team_id];
      const p = profMap[r.user_id];
      return `
        <div class="list-item">
          <span><b>${esc(p?.nick || 'Гравець')}</b> (${p?.elo ?? START_ELO} ELO) хоче в <b>[${esc(t.tag)}] ${esc(t.name)}</b></span>
          <div class="row">
            <button class="sm success" onclick="handleRequest('${esc(r.id)}','${esc(r.team_id)}','${esc(r.user_id)}',true)">Схвалити</button>
            <button class="sm danger" onclick="handleRequest('${esc(r.id)}','${esc(r.team_id)}','${esc(r.user_id)}',false)">Відхилити</button>
          </div>
        </div>
      `;
    }).join('');
  }

  async function handleRequest(reqId, teamId, userId, approve) {
    if (approve) {
      await sb.from('team_members').insert({ team_id: teamId, user_id: userId });
      await sb.from('team_requests').update({ status: 'approved' }).eq('id', reqId);
      showMsg('teamMsg', 'Гравця прийнято в команду!', 'ok');
    } else {
      await sb.from('team_requests').delete().eq('id', reqId);
      showMsg('teamMsg', 'Заявку відхилено.', 'ok');
    }
    loadRequests();
    loadTeams();
  }

  async function loadTeams() {
    const el = document.getElementById('myTeamsList');
    if (!el) return;
    const { data: teams } = await sb.from('teams').select('*').order('created_at', { ascending: false });
    if (!teams?.length) { el.textContent = 'Команд ще немає.'; return; }
    el.innerHTML = teams.map(t => `
      <div class="list-item">
        <div>
          <span class="pill ${t.team_type === 'party' ? 'party' : 'esports'}">${t.team_type === 'party' ? 'ПАТІ' : 'ESPORTS'}</span>
          <b>[${esc(t.tag)}] ${esc(t.name)}</b> (до ${esc(t.max_size)} гравців) — код: <code>${esc(t.invite_code)}</code>
        </div>
        ${(isAdmin || t.captain_id === currentUser?.id) ? `<button class="sm danger" onclick="deleteTeam('${esc(t.id)}')">Видалити</button>` : ''}
      </div>
    `).join('');
  }

  async function deleteTeam(id) {
    await sb.from('teams').delete().eq('id', id);
    showMsg('teamMsg', 'Команду видалено.', 'ok');
    loadTeams();
    if (isAdmin) loadAdminPanel();
  }

  async function createTournament() {
    if (!currentUser) return;
    const name = document.getElementById('tourName')?.value.trim();
    const format = document.getElementById('tourFormat')?.value || '5v5';
    const max_teams = parseInt(document.getElementById('tourMax')?.value, 10) || 8;
    if (!name) return showMsg('tourMsg', 'Введи назву турніру.', 'error');

    const { error } = await sb.from('tournaments').insert({
      name, format, max_teams, created_by: currentUser.id, status: 'open'
    });
    if (error) return showMsg('tourMsg', error.message, 'error');
    const tourNameEl = document.getElementById('tourName');
    if (tourNameEl) tourNameEl.value = '';
    showMsg('tourMsg', 'Турнір створено!', 'ok');
    loadTournaments();
  }

  async function loadTournaments() {
    const el = document.getElementById('tourList');
    if (!el) return;
    const { data: tours, error } = await sb.from('tournaments').select('*').order('created_at', { ascending: false });
    if (error) { el.textContent = 'Помилка: ' + error.message; return; }
    if (!tours?.length) { el.textContent = 'Турнірів ще немає.'; return; }

    el.innerHTML = tours.map(t => `
      <div class="list-item">
        <div>
          <b>${esc(t.name)}</b> <span class="pill live">${esc(t.format)}</span>
          <div class="sub" style="margin:2px 0 0;">Макс. команд: ${esc(t.max_teams)} • Статус: ${esc(t.status || 'open')}</div>
        </div>
        <div class="row">
          <button class="sm success" onclick="joinTournament('${esc(t.id)}')">Реєстрація</button>
          ${isAdmin ? `<button class="sm danger" onclick="deleteTournament('${esc(t.id)}')">Видалити</button>` : ''}
        </div>
      </div>
    `).join('');
  }

  async function joinTournament(tournamentId) {
    if (!currentUser) return;
    const { error } = await sb.from('tournament_entries').upsert(
      { tournament_id: tournamentId, user_id: currentUser.id },
      { onConflict: 'tournament_id,user_id' }
    );
    if (error) return showMsg('tourMsg', error.message, 'error');
    showMsg('tourMsg', 'Ти зареєстрований у турнірі!', 'ok');
  }

  async function deleteTournament(id) {
    await sb.from('tournaments').delete().eq('id', id);
    showMsg('tourMsg', 'Турнір видалено.', 'ok');
    loadTournaments();
  }

  async function loadLeaderboard() {
    const body = document.getElementById('lbBody');
    if (!body) return;
    const { data: rows, error } = await sb.from('profiles').select('*').order('elo', { ascending: false }).limit(50);
    if (error) { body.innerHTML = `<tr><td colspan="7">${esc(error.message)}</td></tr>`; return; }

    body.innerHTML = (rows || []).map((p, i) => {
      const elo = p.elo ?? START_ELO;
      const lvl = getLevel(elo);
      return `
        <tr>
          <td>#${i + 1}</td>
          <td><span class="${lvlClass(lvl)}">${lvl}</span></td>
          <td><b>${esc(p.nick || 'Player')}</b></td>
          <td>${esc(p.roblox || '—')}</td>
          <td>${p.role === 'admin' ? '<span class="admin-badge">ADMIN</span>' : '<span class="pill">PLAYER</span>'}</td>
          <td><b>${elo}</b></td>
          <td>${p.wins || 0} / ${p.losses || 0}</td>
        </tr>
      `;
    }).join('');
  }

  async function loadAdminPanel() {
    const body = document.getElementById('adminUsersBody');
    const teamsEl = document.getElementById('adminTeamsList');
    if (!body || !teamsEl) return;

    const [{ data: users }, { data: teams }] = await Promise.all([
      sb.from('profiles').select('*').order('elo', { ascending: false }),
      sb.from('teams').select('*').order('created_at', { ascending: false })
    ]);

    body.innerHTML = (users || []).map(u => `
      <tr>
        <td><b>${esc(u.nick || '—')}</b></td>
        <td>${esc(u.email || '—')}</td>
        <td>${esc(u.role || 'user')}</td>
        <td><input type="number" value="${u.elo ?? START_ELO}" id="elo-${esc(u.id)}" style="max-width:95px;padding:6px 8px;" /></td>
        <td>
          <div class="row" style="gap:6px;">
            <button class="sm success" onclick="setUserElo('${esc(u.id)}')">Зберегти</button>
            <button class="sm secondary" onclick="toggleAdminRole('${esc(u.id)}','${u.role === 'admin' ? 'user' : 'admin'}')">
              ${u.role === 'admin' ? 'Зняти адміна' : 'Дати адміна'}
            </button>
          </div>
        </td>
      </tr>
    `).join('');

    teamsEl.innerHTML = (teams || []).length
      ? teams.map(t => `
          <div class="list-item">
            <span><b>[${esc(t.tag)}] ${esc(t.name)}</b> — код: <code>${esc(t.invite_code)}</code></span>
            <button class="sm danger" onclick="deleteTeam('${esc(t.id)}')">Видалити</button>
          </div>
        `).join('')
      : 'Команд немає.';
  }

  async function setUserElo(id) {
    const elo = parseInt(document.getElementById('elo-' + id)?.value, 10);
    if (!Number.isFinite(elo)) return;
    const { error } = await sb.from('profiles').update({ elo }).eq('id', id);
    if (error) return showMsg('adminMsg', error.message, 'error');
    if (currentUser && id === currentUser.id) { currentProfile.elo = elo; updateProfileUI(); }
    showMsg('adminMsg', 'ELO оновлено.', 'ok');
  }

  async function toggleAdminRole(id, nextRole) {
    const { error } = await sb.from('profiles').update({ role: nextRole }).eq('id', id);
    if (error) return showMsg('adminMsg', error.message, 'error');
    showMsg('adminMsg', 'Роль оновлено.', 'ok');
    loadAdminPanel();
  }

  Object.assign(window, {
    switchTab, register, login, logout, initSession,
    toggleQueue, banMap, finishMatch,
    createTeam, requestJoinTeam, handleRequest, loadTeams, deleteTeam,
    createTournament, loadTournaments, joinTournament, deleteTournament,
    loadLeaderboard, loadAdminPanel, setUserElo, toggleAdminRole
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSession);
  } else {
    initSession();
  }
})();
