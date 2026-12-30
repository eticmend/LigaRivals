function switchTab(name, btn) {
    activeTab = name;
    ['play', 'friends', 'teams', 'tournaments', 'news', 'leaderboard', 'admin'].forEach(t => {
        const el = document.getElementById('tab-' + t);
        if (el) el.classList.toggle('hidden', t !== name);
    });
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
    refreshActiveTab();
}

function refreshActiveTab() {
    if (!currentUser) return;
    if (activeTab === 'play') loadMatchHistory();
    if (activeTab === 'friends') loadFriends();
    if (activeTab === 'teams') { loadTeams(); loadRequests(); loadChatMessages(); }
    if (activeTab === 'tournaments') loadTournaments();
    if (activeTab === 'news') loadNews();
    if (activeTab === 'leaderboard') loadLeaderboard();
    if (activeTab === 'admin' && isAdmin) loadAdminPanel();
}

function setupRealtime() {
    if (realtimeChannel) sb.removeChannel(realtimeChannel);
    realtimeChannel = sb.channel('liga-rivals-live')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'team_messages' }, () => { if (activeTab === 'teams') loadChatMessages(); })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'friends' }, () => { if (activeTab === 'friends') loadFriends(); })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'game_invites' }, () => { if (activeTab === 'friends') loadFriends(); })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'news' }, () => { if (activeTab === 'news') loadNews(); })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'teams' }, () => { if (activeTab === 'teams' || activeTab === 'tournaments') { loadTeams(); loadTournaments(); } })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'tournaments' }, () => { if (activeTab === 'tournaments') loadTournaments(); })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'tournament_participants' }, () => { if (activeTab === 'tournaments') loadTournaments(); })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'team_creation_requests' }, () => { if (activeTab === 'admin' && isAdmin) loadAdminPanel(); })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'tournament_creation_requests' }, () => { if (activeTab === 'admin' && isAdmin) loadAdminPanel(); })
        .subscribe();

    setInterval(() => {
        if (currentUser && !document.hidden) refreshActiveTab();
    }, 12000);
}

// QUEUE & MATCH
async function toggleQueue() {
    const btn = document.getElementById('btnQueue');
    const status = document.getElementById('queueStatus');
    const mode = document.getElementById('queueMode').value;
    const needed = parseInt(mode[0], 10) * 2;

    if (!inQueue) {
        const { error } = await sb.from('queue').upsert({ user_id: currentUser.id, mode, elo: currentProfile.elo ?? START_ELO });
        if (error) return showMsg('playMsg', error.message, 'error');
        inQueue = true; btn.textContent = 'Вийти з черги'; btn.classList.add('secondary');
        status.textContent = `Пошук ${mode}...`; status.classList.add('live');
        queueTimer = setInterval(() => checkMatch(mode, needed), 2500);
    } else {
        await sb.from('queue').delete().eq('user_id', currentUser.id);
        inQueue = false; clearInterval(queueTimer);
        btn.textContent = 'Знайти матч'; btn.classList.remove('secondary');
        status.textContent = 'Не в черзі'; status.classList.remove('live');
    }
}

async function checkMatch(mode, needed) {
    const { data: q } = await sb.from('queue').select('*').eq('mode', mode);
    if (q && q.length >= needed) {
        clearInterval(queueTimer); inQueue = false;
        await sb.from('queue').delete().eq('user_id', currentUser.id);
        activeMatch = { id: Math.floor(1000 + Math.random() * 9000), mode, banned: [], picked: null };
        renderMatch(q.length);
    }
}

function renderMatch(count) {
    document.getElementById('matchCard').classList.remove('hidden');
    document.getElementById('matchIdLabel').textContent = `${activeMatch.mode} #${activeMatch.id}`;
    document.getElementById('matchPlayers').textContent = `Зібрано ${count} гравців. Баніть карти до останньої!`;
    const pool = document.getElementById('mapPool');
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
    const delta = won ? 25 : -20;
    const newElo = Math.max(100, (currentProfile.elo ?? START_ELO) + delta);
    const wins = (currentProfile.wins || 0) + (won ? 1 : 0);
    const losses = (currentProfile.losses || 0) + (won ? 0 : 1);
    await Promise.all([
        sb.from('profiles').update({ elo: newElo, wins, losses }).eq('id', currentUser.id),
        sb.from('matches').insert({ user_id: currentUser.id, mode: activeMatch?.mode || '1v1', map_name: activeMatch?.picked || 'Arena', result: won ? 'WIN' : 'LOSS', elo_change: delta })
    ]);
    currentProfile.elo = newElo; currentProfile.wins = wins; currentProfile.losses = losses;
    updateProfileUI();
    document.getElementById('matchCard').classList.add('hidden');
    document.getElementById('btnQueue').textContent = 'Знайти матч';
    document.getElementById('btnQueue').classList.remove('secondary');
    document.getElementById('queueStatus').textContent = 'Не в черзі';
    document.getElementById('queueStatus').classList.remove('live');
    showMsg('playMsg', won ? `Перемога! +25 ELO (${newElo})` : `Поразка. -20 ELO (${newElo})`, won ? 'ok' : 'error');
    loadMatchHistory();
}

async function loadMatchHistory() {
    const el = document.getElementById('matchHistory');
    const { data } = await sb.from('matches').select('*').eq('user_id', currentUser.id).order('created_at', { ascending: false }).limit(8);
    el.innerHTML = (!data || !data.length) ? 'Ще немає зіграних матчів.' : data.map(m => `
    <div class="list-item">
      <span><span class="pill ${m.result === 'WIN' ? 'live' : 'loss'}">${m.result}</span> <b>${m.mode}</b> — ${m.map_name}</span>
      <b style="color:${m.elo_change >= 0 ? 'var(--green)' : 'var(--red)'};">${m.elo_change >= 0 ? '+' : ''}${m.elo_change} ELO</b>
    </div>`).join('');
}

// TOURNAMENTS
async function createTournament() {
    const name = document.getElementById('tourName').value.trim();
    const format = document.getElementById('tourFormat').value;
    const max_teams = parseInt(document.getElementById('tourMax').value, 10) || 8;
    const note = document.getElementById('tourNote')?.value.trim() || '';
    if (!name) return showMsg('tourMsg', 'Введи назву турніру.', 'error');

    if (!isAdmin) {
        const { error } = await sb.from('tournament_creation_requests').insert({ user_id: currentUser.id, name, format, max_teams, note, status: 'pending' });
        if (error) return showMsg('tourMsg', 'Помилка запиту: ' + error.message, 'error');
        document.getElementById('tourName').value = '';
        if (document.getElementById('tourNote')) document.getElementById('tourNote').value = '';
        return showMsg('tourMsg', `Запит на створення турніру "${name}" відправлено адміну!`, 'ok');
    }

    const { error } = await sb.from('tournaments').insert({ name, format, max_teams, created_by: currentUser.id });
    if (error) return showMsg('tourMsg', error.message, 'error');
    showMsg('tourMsg', 'Турнір створено!', 'ok');
    loadTournaments();
}

async function joinTournament(tournamentId, teamId = null) {
    const { error } = await sb.from('tournament_participants').upsert(
        { tournament_id: tournamentId, user_id: currentUser.id, team_id: teamId || null, status: 'pending' },
        { onConflict: 'tournament_id,user_id' }
    );
    if (error) return showMsg('tourMsg', error.message, 'error');
    showMsg('tourMsg', 'Заявку на участь у турнірі надіслано!', 'ok');
    loadTournaments();
}

async function leaveTournament(tournamentId) {
    await sb.from('tournament_participants').delete().eq('tournament_id', tournamentId).eq('user_id', currentUser.id);
    loadTournaments();
}

async function handleTourParticipantRequest(partId, approve) {
    if (approve) {
        await sb.from('tournament_participants').update({ status: 'approved' }).eq('id', partId);
        showMsg('tourMsg', 'Учасника прийнято в турнір!', 'ok');
    } else {
        await sb.from('tournament_participants').delete().eq('id', partId);
        showMsg('tourMsg', 'Заявку відхилено.', 'ok');
    }
    loadTournaments();
}

async function loadTournaments() {
    const el = document.getElementById('tourList');
    const reqEl = document.getElementById('tourRequestsList');
    const [{ data: tours }, { data: parts }, { data: teams }, { data: profiles }] = await Promise.all([
        sb.from('tournaments').select('*').order('created_at', { ascending: false }),
        sb.from('tournament_participants').select('id, tournament_id, user_id, team_id, status'),
        sb.from('teams').select('*'),
        sb.from('profiles').select('id, nick, elo')
    ]);

    const myTeams = (teams || []).filter(t => isAdmin || t.captain_id === currentUser.id);
    const tMap = Object.fromEntries((tours || []).map(t => [t.id, t]));
    const teamMap = Object.fromEntries((teams || []).map(t => [t.id, t]));
    const pMap = Object.fromEntries((profiles || []).map(p => [p.id, p]));

    if (reqEl) {
        const pendingReqs = (parts || []).filter(p => p.status === 'pending' && tMap[p.tournament_id] && (isAdmin || tMap[p.tournament_id].created_by === currentUser.id));
        reqEl.innerHTML = !pendingReqs.length ? 'Немає активних заявок.' : pendingReqs.map(r => {
            const tr = tMap[r.tournament_id];
            const tm = r.team_id ? teamMap[r.team_id] : null;
            const who = tm ? `[${tm.tag}] ${tm.name}` : (pMap[r.user_id]?.nick || 'Гравець');
            return `<div class="list-item"><span><b>${who}</b> подав заявку в <b>${tr.name}</b></span><div class="row"><button class="sm success" onclick="handleTourParticipantRequest('${r.id}', true)">Схвалити</button><button class="sm danger" onclick="handleTourParticipantRequest('${r.id}', false)">Відхилити</button></div></div>`;
        }).join('');
    }

    el.innerHTML = (!tours || !tours.length) ? 'Турнірів ще немає.' : tours.map(t => {
        const tParts = (parts || []).filter(p => p.tournament_id === t.id);
        const approvedCount = tParts.filter(p => p.status === 'approved').length;
        const myEntry = tParts.find(p => p.user_id === currentUser.id);
        const full = approvedCount >= t.max_teams;
        const teamOptions = myTeams.map(tm => `<option value="${tm.id}">[${tm.tag}] ${tm.name}</option>`).join('');
        return `<div class="list-item"><span><b>${t.name}</b> — ${t.format} | Підтверджено: <b>${approvedCount} / ${t.max_teams}</b></span><div class="row">${
            myEntry
                ? (myEntry.status === 'approved' ? `<span class="pill live">У турнірі</span><button class="sm secondary" onclick="leaveTournament('${t.id}')">Вийти</button>` : `<span class="pill">Очікує схвалення</span><button class="sm secondary" onclick="leaveTournament('${t.id}')">Скасувати</button>`)
                : full ? `<span class="pill">Місць немає</span>` : `<button class="sm success" onclick="joinTournament('${t.id}', null)">Заявка (Соло)</button>${teamOptions ? `<select id="tTeam_${t.id}" style="min-width:130px;padding:6px 8px;font-size:0.8rem;">${teamOptions}</select><button class="sm" onclick="joinTournament('${t.id}', document.getElementById('tTeam_${t.id}').value)">Заявка командою</button>` : ''}`
        }${(isAdmin || t.created_by === currentUser.id) ? `<button class="sm danger" onclick="deleteTournament('${t.id}')">Видалити</button>` : ''}</div></div>`;
    }).join('');
}

async function deleteTournament(id) {
    await sb.from('tournaments').delete().eq('id', id);
    loadTournaments();
}

// NEWS
async function createNews() {
    const title = document.getElementById('newsTitle').value.trim();
    const tag = document.getElementById('newsTag').value;
    const body = document.getElementById('newsBody').value.trim();
    if (!title || !body) return showMsg('newsMsg', 'Заповни заголовок і текст.', 'error');
    const { error } = await sb.from('news').insert({ title, tag, body, author_id: currentUser.id });
    if (error) return showMsg('newsMsg', error.message, 'error');
    document.getElementById('newsTitle').value = '';
    document.getElementById('newsBody').value = '';
    showMsg('newsMsg', 'Новину опубліковано!', 'ok');
    loadNews();
}

async function loadNews() {
    const el = document.getElementById('newsList');
    const { data } = await sb.from('news').select('*').order('created_at', { ascending: false }).limit(30);
    el.innerHTML = (!data || !data.length) ? 'Новин ще немає.' : data.map(n => `
    <div class="list-item" style="align-items:flex-start;">
      <div style="flex:1;min-width:220px;">
        <div class="row" style="margin-bottom:6px;"><span class="pill live">${n.tag}</span><b>${n.title.replace(/</g, '&lt;')}</b></div>
        <div style="color:var(--muted);font-size:0.9rem;">${n.body.replace(/</g, '&lt;')}</div>
      </div>
      ${isAdmin ? `<button class="sm danger" onclick="deleteNews('${n.id}')">Видалити</button>` : ''}
    </div>`).join('');
}

async function deleteNews(id) {
    await sb.from('news').delete().eq('id', id);
    loadNews();
}

// LEADERBOARD
async function loadLeaderboard() {
    const tbody = document.getElementById('lbBody');
    const { data } = await sb.from('profiles').select('*').order('elo', { ascending: false }).limit(50);
    tbody.innerHTML = (!data || !data.length) ? '<tr><td colspan="7">Гравців ще немає</td></tr>' : data.map((p, i) => {
        const elo = p.elo ?? START_ELO;
        const lvl = getLevel(elo);
        return `<tr><td>${i + 1}</td><td><span class="${lvlClass(lvl)}">${lvl}</span></td><td><b>${p.nick}</b></td><td>${p.roblox || '-'}</td><td>${p.role === 'admin' ? '<span class="admin-badge">ADMIN</span>' : 'USER'}</td><td><b>${elo}</b></td><td>${p.wins || 0} / ${p.losses || 0} (${getWinrate(p.wins, p.losses)}%)</td></tr>`;
    }).join('');
}

// ADMIN
async function loadAdminPanel() {
    const [{ data: creqs }, { data: treqs }, { data: users }, { data: teams }] = await Promise.all([
        sb.from('team_creation_requests').select('*').eq('status', 'pending').order('created_at', { ascending: false }),
        sb.from('tournament_creation_requests').select('*').eq('status', 'pending').order('created_at', { ascending: false }),
        sb.from('profiles').select('*').order('elo', { ascending: false }),
        sb.from('teams').select('*')
    ]);
    const pMap = Object.fromEntries((users || []).map(u => [u.id, u]));

    document.getElementById('adminTeamReqList').innerHTML = (!creqs || !creqs.length) ? 'Немає нових запитів на кіберкоманди.' : creqs.map(r => `
    <div class="list-item"><div><span class="pill esports">ESPORTS</span> <b>[${r.tag}] ${r.name}</b> (до ${r.max_size}) від <b>${pMap[r.user_id]?.nick || 'Гравець'}</b>${r.note ? `<div style="font-size:0.8rem;color:var(--muted);">Коментар: ${r.note}</div>` : ''}</div><div class="row"><button class="sm success" onclick="handleTeamCreation('${r.id}',true)">Схвалити</button><button class="sm danger" onclick="handleTeamCreation('${r.id}',false)">Відхилити</button></div></div>`).join('');

    document.getElementById('adminTourReqList').innerHTML = (!treqs || !treqs.length) ? 'Немає нових запитів на турніри.' : treqs.map(r => `
    <div class="list-item"><div><span class="pill live">${r.format}</span> <b>${r.name}</b> (до ${r.max_teams}) від <b>${pMap[r.user_id]?.nick || 'Гравець'}</b>${r.note ? `<div style="font-size:0.8rem;color:var(--muted);">Коментар: ${r.note}</div>` : ''}</div><div class="row"><button class="sm success" onclick="handleTourCreation('${r.id}',true)">Схвалити</button><button class="sm danger" onclick="handleTourCreation('${r.id}',false)">Відхилити</button></div></div>`).join('');

    document.getElementById('adminUsersBody').innerHTML = (users || []).map(u => `
    <tr><td><b>${u.nick}</b></td><td>${u.email || '-'}</td><td>${u.role === 'admin' ? '<span class="admin-badge">ADMIN</span>' : 'user'}</td><td>${u.elo ?? START_ELO}</td><td class="row"><button class="sm secondary" onclick="adminAddElo('${u.id}',${(u.elo ?? START_ELO) + 50})">+50</button><button class="sm secondary" onclick="adminAddElo('${u.id}',${Math.max(100, (u.elo ?? START_ELO) - 50)})">-50</button><button class="sm ${u.role === 'admin' ? 'danger' : 'success'}" onclick="adminToggleRole('${u.id}','${u.role === 'admin' ? 'user' : 'admin'}')">${u.role === 'admin' ? 'Забрати адмінку' : 'Дати адмінку'}</button></td></tr>`).join('');

    document.getElementById('adminTeamsList').innerHTML = (teams || []).map(t => `
    <div class="list-item"><span><b>[${t.tag}] ${t.name}</b> (${t.team_type})</span><button class="sm danger" onclick="deleteTeam('${t.id}')">Видалити</button></div>`).join('') || 'Команд немає';
}

async function handleTeamCreation(reqId, approve) {
    if (approve) {
        const { data: r } = await sb.from('team_creation_requests').select('*').eq('id', reqId).single();
        if (r) {
            const invite_code = Math.random().toString(36).substring(2, 8).toUpperCase();
            const { data: team } = await sb.from('teams').insert({ name: r.name, tag: r.tag, team_type: 'esports', max_size: r.max_size, captain_id: r.user_id, invite_code }).select().single();
            if (team) await sb.from('team_members').insert({ team_id: team.id, user_id: r.user_id });
            await sb.from('team_creation_requests').update({ status: 'approved' }).eq('id', reqId);
            showMsg('adminMsg', `Кіберкоманду [${r.tag}] ${r.name} схвалено!`, 'ok');
        }
    } else {
        await sb.from('team_creation_requests').delete().eq('id', reqId);
        showMsg('adminMsg', 'Запит на команду відхилено.', 'ok');
    }
    loadAdminPanel();
}

async function handleTourCreation(reqId, approve) {
    if (approve) {
        const { data: r } = await sb.from('tournament_creation_requests').select('*').eq('id', reqId).single();
        if (r) {
            await sb.from('tournaments').insert({ name: r.name, format: r.format, max_teams: r.max_teams, created_by: r.user_id });
            await sb.from('tournament_creation_requests').update({ status: 'approved' }).eq('id', reqId);
            showMsg('adminMsg', `Турнір "${r.name}" схвалено!`, 'ok');
        }
    } else {
        await sb.from('tournament_creation_requests').delete().eq('id', reqId);
        showMsg('adminMsg', 'Запит на турнір відхилено.', 'ok');
    }
    loadAdminPanel();
    loadTournaments();
}

async function adminAddElo(id, newElo) {
    await sb.from('profiles').update({ elo: newElo }).eq('id', id);
    showMsg('adminMsg', 'ELO оновлено!', 'ok');
    loadAdminPanel();
}

async function adminToggleRole(id, newRole) {
    await sb.from('profiles').update({ role: newRole }).eq('id', id);
    showMsg('adminMsg', `Роль змінено на ${newRole}!`, 'ok');
    loadAdminPanel();
}

// ЗАПУСК
initSession();
