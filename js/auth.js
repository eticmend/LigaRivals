async function register() {
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const nick = document.getElementById('nick').value.trim() || email.split('@')[0];
    const roblox = document.getElementById('roblox').value.trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 6) {
        return showMsg('authMsg', 'Введи коректний email і пароль (6+ символів).', 'error');
    }

    const { data, error } = await sb.auth.signUp({ email, password, options: { data: { nick, roblox } } });
    if (error) return showMsg('authMsg', error.message, 'error');

    if (data.user) {
        const role = email.toLowerCase() === ADMIN_EMAIL ? 'admin' : 'user';
        await sb.from('profiles').upsert({ id: data.user.id, nick, roblox, email, role, elo: START_ELO, wins: 0, losses: 0 });
    }

    showMsg('authMsg', 'Реєстрація успішна! Стартовий рейтинг: 500 ELO.', 'ok');
    await initSession();
}

async function login() {
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) return showMsg('authMsg', error.message, 'error');
    await initSession();
}

async function logout() {
    await sb.auth.signOut();
    location.reload();
}

async function initSession() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) {
        document.getElementById('authSection').classList.remove('hidden');
        document.getElementById('appSection').classList.add('hidden');
        document.getElementById('userBar').classList.add('hidden');
        return;
    }

    currentUser = session.user;
    let { data: prof } = await sb.from('profiles').select('*').eq('id', currentUser.id).single();
    const shouldBeAdmin = (currentUser.email || '').toLowerCase() === ADMIN_EMAIL;

    if (!prof) {
        const meta = currentUser.user_metadata || {};
        const { data: created } = await sb.from('profiles').upsert({
            id: currentUser.id,
            nick: meta.nick || currentUser.email.split('@')[0],
            roblox: meta.roblox || '',
            email: currentUser.email,
            role: shouldBeAdmin ? 'admin' : 'user',
            elo: START_ELO, wins: 0, losses: 0
        }).select().single();
        prof = created;
    } else if (shouldBeAdmin && prof.role !== 'admin') {
        await sb.from('profiles').update({ role: 'admin', email: currentUser.email }).eq('id', currentUser.id);
        prof.role = 'admin';
    }

    currentProfile = prof || { nick: currentUser.email, elo: START_ELO, wins: 0, losses: 0, role: 'user' };
    isAdmin = shouldBeAdmin || currentProfile.role === 'admin';

    updateProfileUI();
    updateTeamBtnText();
    updateTourBtnText();

    document.getElementById('navRoleBadge').classList.toggle('hidden', !isAdmin);
    document.getElementById('adminTabBtn').classList.toggle('hidden', !isAdmin);
    document.getElementById('adminNewsCreator').classList.toggle('hidden', !isAdmin);
    document.getElementById('authSection').classList.add('hidden');
    document.getElementById('appSection').classList.remove('hidden');
    document.getElementById('userBar').classList.remove('hidden');

    setupRealtime();
    loadMatchHistory();
}
