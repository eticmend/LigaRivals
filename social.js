// FRIENDS & GAME INVITES
async function sendFriendRequest() {
    const q = document.getElementById('friendSearch').value.trim();
    if (!q) return showMsg('friendMsg', 'Введи нік або email.', 'error');

    const { data: users } = await sb.from('profiles').select('id, nick, email');
    const target = (users || []).find(u =>
            u.id !== currentUser.id && (
                (u.nick || '').toLowerCase() === q.toLowerCase() ||
                (u.email || '').toLowerCase() === q.toLowerCase()
            )
    );
    if (!target) return showMsg('friendMsg', 'Гравця не знайдено.', 'error');

    const { error } = await sb.from('friends').upsert(
        { user_id: currentUser.id, friend_id: target.id, status: 'pending' },
        { onConflict: 'user_id,friend_id' }
    );
    if (error) return showMsg('friendMsg', error.message, 'error');
    document.getElementById('friendSearch').value = '';
    showMsg('friendMsg', `Запит у друзі надіслано гравцю ${target.nick}!`, 'ok');
    loadFriends();
}

async function handleFriendRequest(reqId, accept) {
    if (accept) {
        await sb.from('friends').update({ status: 'accepted' }).eq('id', reqId);
        showMsg('friendMsg', 'Друга додано!', 'ok');
    } else {
        await sb.from('friends').delete().eq('id', reqId);
        showMsg('friendMsg', 'Запит відхилено.', 'ok');
    }
    loadFriends();
}

async function sendGameInvite(friendId, mode) {
    const { error } = await sb.from('game_invites').insert({
        from_user_id: currentUser.id, to_user_id: friendId, mode, status: 'pending'
    });
    if (error) return showMsg('friendMsg', error.message, 'error');
    showMsg('friendMsg', `Запрошення в ${mode} надіслано!`, 'ok');
}

async function handleGameInvite(invId, mode, accept) {
    if (accept) {
        await sb.from('game_invites').update({ status: 'accepted' }).eq('id', invId);
        document.getElementById('queueMode').value = mode;
        switchTab('play', document.querySelectorAll('.tab-btn')[0]);
        if (!inQueue) toggleQueue();
    } else {
        await sb.from('game_invites').delete().eq('id', invId);
        loadFriends();
    }
}

async function loadFriends() {
    const [{ data: frs }, { data: profiles }, { data: invs }] = await Promise.all([
        sb.from('friends').select('*'),
        sb.from('profiles').select('id, nick, elo'),
        sb.from('game_invites').select('*').eq('to_user_id', currentUser.id).eq('status', 'pending')
    ]);
    const pMap = Object.fromEntries((profiles || []).map(p => [p.id, p]));

    document.getElementById('gameInvitesList').innerHTML = (!invs || !invs.length)
        ? 'Немає активних запрошень у гру.'
        : invs.map(i => `
      <div class="list-item">
        <span><b>${pMap[i.from_user_id]?.nick || 'Друг'}</b> кличе в <b>${i.mode}</b></span>
        <div class="row">
          <button class="sm success" onclick="handleGameInvite('${i.id}','${i.mode}',true)">Прийняти</button>
          <button class="sm danger" onclick="handleGameInvite('${i.id}','${i.mode}',false)">Відхилити</button>
        </div>
      </div>`).join('');

    const incoming = (frs || []).filter(f => f.friend_id === currentUser.id && f.status === 'pending');
    document.getElementById('friendRequestsList').innerHTML = !incoming.length
        ? 'Немає нових запитів.'
        : incoming.map(r => `
      <div class="list-item">
        <span><b>${pMap[r.user_id]?.nick || 'Гравець'}</b> (${pMap[r.user_id]?.elo ?? START_ELO} ELO)</span>
        <div class="row">
          <button class="sm success" onclick="handleFriendRequest('${r.id}',true)">Прийняти</button>
          <button class="sm danger" onclick="handleFriendRequest('${r.id}',false)">Відхилити</button>
        </div>
      </div>`).join('');

    const accepted = (frs || []).filter(f => f.status === 'accepted' && (f.user_id === currentUser.id || f.friend_id === currentUser.id));
    document.getElementById('friendsList').innerHTML = !accepted.length
        ? 'У тебе ще немає друзів. Додай першого!'
        : accepted.map(f => {
            const fid = f.user_id === currentUser.id ? f.friend_id : f.user_id;
            const p = pMap[fid] || { nick: 'Гравець', elo: START_ELO };
            const lvl = getLevel(p.elo ?? START_ELO);
            return `
        <div class="list-item">
          <span><span class="${lvlClass(lvl)}">${lvl}</span> <b>${p.nick}</b> (${p.elo ?? START_ELO} ELO)</span>
          <div class="row">
            <select id="invMode_${fid}" style="min-width:85px;padding:6px 8px;font-size:0.8rem;">
              <option value="1v1">1v1</option>
              <option value="2v2">2v2</option>
              <option value="3v3">3v3</option>
              <option value="4v4">4v4</option>
              <option value="5v5">5v5</option>
            </select>
            <button class="sm" onclick="sendGameInvite('${fid}', document.getElementById('invMode_${fid}').value)">Покликати в гру</button>
          </div>
        </div>`;
        }).join('');
}

// TEAMS & PRIVATE CHAT
async function createTeam() {
    const name = document.getElementById('teamName').value.trim();
    const tag = document.getElementById('teamTag').value.trim().toUpperCase();
    const note = document.getElementById('teamNote').value.trim();
    const team_type = document.getElementById('teamType').value;
    const max_size = parseInt(document.getElementById('teamMaxSize').value, 10) || 5;
    if (!name || !tag) return showMsg('teamMsg', 'Введи назву і тег.', 'error');

    if (team_type === 'esports' && !isAdmin) {
        const { error } = await sb.from('team_creation_requests').insert({ user_id: currentUser.id, name, tag, max_size, note, status: 'pending' });
        if (error) return showMsg('teamMsg', 'Помилка запиту: ' + error.message, 'error');
        showMsg('teamMsg', `Запит на ESPORTS команду [${tag}] ${name} відправлено адміну!`, 'ok');
        return;
    }

    const invite_code = Math.random().toString(36).substring(2, 8).toUpperCase();
    const { data: team, error } = await sb.from('teams').insert({ name, tag, team_type, max_size, captain_id: currentUser.id, invite_code }).select().single();
    if (error) return showMsg('teamMsg', error.message, 'error');
    await sb.from('team_members').insert({ team_id: team.id, user_id: currentUser.id });
    showMsg('teamMsg', `Створено! Код: ${invite_code}`, 'ok');
    loadTeams();
}

async function requestJoinTeam() {
    const code = document.getElementById('joinCode').value.trim().toUpperCase();
    if (!code) return showMsg('teamMsg', 'Введи код команди.', 'error');
    const { data: team } = await sb.from('teams').select('*').eq('invite_code', code).single();
    if (!team) return showMsg('teamMsg', 'Команду не знайдено.', 'error');
    const { error } = await sb.from('team_requests').upsert({ team_id: team.id, user_id: currentUser.id, status: 'pending' }, { onConflict: 'team_id,user_id' });
    if (error) return showMsg('teamMsg', error.message, 'error');
    showMsg('teamMsg', `Заявку надіслано в [${team.tag}] ${team.name}!`, 'ok');
    loadRequests();
}

async function loadRequests() {
    const el = document.getElementById('requestsList');
    const { data: reqs } = await sb.from('team_requests').select('*').eq('status', 'pending');
    if (!reqs || !reqs.length) { el.textContent = 'Немає активних заявок.'; return; }
    const [{ data: teams }, { data: profiles }] = await Promise.all([sb.from('teams').select('*'), sb.from('profiles').select('id, nick, elo')]);
    const tMap = Object.fromEntries((teams || []).map(t => [t.id, t]));
    const pMap = Object.fromEntries((profiles || []).map(p => [p.id, p]));
    const visible = reqs.filter(r => tMap[r.team_id] && (isAdmin || tMap[r.team_id].captain_id === currentUser.id));
    el.innerHTML = !visible.length ? 'Немає заявок до твоїх команд.' : visible.map(r => `
    <div class="list-item">
      <span><b>${pMap[r.user_id]?.nick || 'Гравець'}</b> (${pMap[r.user_id]?.elo ?? START_ELO} ELO) хоче в <b>[${tMap[r.team_id].tag}] ${tMap[r.team_id].name}</b></span>
      <div class="row">
        <button class="sm success" onclick="handleRequest('${r.id}','${r.team_id}','${r.user_id}',true)">Схвалити</button>
        <button class="sm danger" onclick="handleRequest('${r.id}','${r.team_id}','${r.user_id}',false)">Відхилити</button>
      </div>
    </div>`).join('');
}

async function handleRequest(reqId, teamId, userId, approve) {
    if (approve) {
        await sb.from('team_members').insert({ team_id: teamId, user_id: userId });
        await sb.from('team_requests').update({ status: 'approved' }).eq('id', reqId);
    } else {
        await sb.from('team_requests').delete().eq('id', reqId);
    }
    loadRequests();
    loadTeams();
}

async function loadTeams() {
    const el = document.getElementById('myTeamsList');
    const sel = document.getElementById('chatTeamSelect');
    const prevSel = sel.value;

    const [{ data: teams }, { data: members }] = await Promise.all([
        sb.from('teams').select('*').order('created_at', { ascending: false }),
        sb.from('team_members').select('team_id, user_id').eq('user_id', currentUser.id)
    ]);
    const allTeams = teams || [];
    myTeamIds = new Set((members || []).map(m => m.team_id));
    allTeams.forEach(t => { if (t.captain_id === currentUser.id) myTeamIds.add(t.id); });

    const chatTeams = isAdmin ? allTeams : allTeams.filter(t => myTeamIds.has(t.id));
    sel.innerHTML = chatTeams.length
        ? chatTeams.map(t => `<option value="${t.id}">[${t.tag}] ${t.name} (${t.team_type === 'party' ? 'ПАТІ' : 'ESPORTS'})</option>`).join('')
        : '<option value="">Ти ще не в жодній команді чи паті</option>';
    if (prevSel && chatTeams.some(t => t.id === prevSel)) sel.value = prevSel;

    el.innerHTML = !allTeams.length ? 'Команд ще немає.' : allTeams.map(t => `
    <div class="list-item">
      <div>
        <span class="pill ${t.team_type === 'party' ? 'party' : 'esports'}">${t.team_type === 'party' ? 'ПАТІ' : 'ESPORTS'}</span>
        <b>[${t.tag}] ${t.name}</b> (до ${t.max_size}) — код: <code>${t.invite_code}</code>
      </div>
      <div class="row">
        <button class="sm secondary" onclick="copyCode('${t.invite_code}')">Копіювати код</button>
        ${(isAdmin || t.captain_id === currentUser.id) ? `<button class="sm danger" onclick="deleteTeam('${t.id}')">Видалити</button>` : ''}
      </div>
    </div>`).join('');
}

async function deleteTeam(id) {
    await sb.from('teams').delete().eq('id', id);
    loadTeams();
    if (isAdmin) loadAdminPanel();
}

async function loadChatMessages() {
    const teamId = document.getElementById('chatTeamSelect').value;
    const box = document.getElementById('chatBox');
    if (!teamId || (!isAdmin && !myTeamIds.has(teamId))) {
        box.innerHTML = '<div class="sub">Доступ закрито. Вступи в команду або паті, щоб бачити чат.</div>';
        return;
    }
    const { data: msgs, error } = await sb.from('team_messages').select('*').eq('team_id', teamId).order('created_at', { ascending: true }).limit(80);
    if (error) { box.innerHTML = '<div class="sub">Немає доступу до цього чату.</div>'; return; }
    if (!msgs || !msgs.length) { box.innerHTML = '<div class="sub">Повідомлень ще немає. Напиши першим!</div>'; return; }
    box.innerHTML = msgs.map(m => `
    <div class="chat-msg ${m.user_id === currentUser.id ? 'mine' : ''}">
      <div class="chat-meta"><b>${m.nick}</b><span>${new Date(m.created_at).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })}</span></div>
      <div>${m.message.replace(/</g, '&lt;')}</div>
    </div>`).join('');
    box.scrollTop = box.scrollHeight;
}

async function sendChatMessage() {
    const teamId = document.getElementById('chatTeamSelect').value;
    const input = document.getElementById('chatInput');
    const text = input.value.trim();
    if (!teamId || !text || (!isAdmin && !myTeamIds.has(teamId))) return;
    input.value = '';
    await sb.from('team_messages').insert({
        team_id: teamId, user_id: currentUser.id, nick: currentProfile?.nick || currentUser.email, message: text
    });
    loadChatMessages();
}
