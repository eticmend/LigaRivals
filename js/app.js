(function initLigaApp() {
    const MAPS = ['Arena', 'Backrooms', 'Bridge', 'Construction', 'Crossroads', 'Docks', 'Onyx', 'Station'];
    const state = {
        maps: MAPS.map(name => ({ name, status: 'available' })),
        searching: false,
        searchTimer: null,
        chat: [
            { author: 'System', text: 'Ласкаво просимо на Liga Rivals! Новорічний сезон 2027 відкрито 🎄', time: '00:00', mine: false }
        ],
        leaderboard: [
            { nick: 'eticmend', elo: 1240, wins: 34, matches: 45 },
            { nick: 'ShadowRival', elo: 980, wins: 22, matches: 35 },
            { nick: 'NeonAim', elo: 840, wins: 19, matches: 32 },
            { nick: 'CyberWolf', elo: 710, wins: 15, matches: 29 },
            { nick: 'FrostByte', elo: 560, wins: 8, matches: 18 }
        ],
        teams: [
            { name: 'Cyber UA', tag: 'CYBR', elo: 1120, members: 4 },
            { name: 'Neon Force', tag: 'NEON', elo: 890, members: 3 },
            { name: 'Winter Squad', tag: 'WNTR', elo: 640, members: 5 }
        ],
        tournaments: [
            { title: 'Liga Rivals New Year Cup 2027', prize: '2000 Robux + VIP', status: 'Реєстрація', teams: '6 / 8' },
            { title: 'Weekend 2v2 Aim Showdown', prize: 'VIP + Бейдж', status: 'LIVE', teams: '8 / 8' }
        ]
    };

    const escapeHtml = window.LR_UTILS?.escapeHtml || (value => String(value ?? ''));

    function getLevelClass(elo) {
        if (elo >= 1000) return 'lvl lvl-high';
        if (elo >= 750) return 'lvl lvl-mid';
        return 'lvl';
    }

    function getLevelNumber(elo) {
        if (elo >= 1200) return 10;
        if (elo >= 1050) return 9;
        if (elo >= 950) return 8;
        if (elo >= 850) return 7;
        if (elo >= 750) return 6;
        if (elo >= 600) return 5;
        if (elo >= 450) return 4;
        if (elo >= 300) return 3;
        if (elo >= 150) return 2;
        return 1;
    }

    function renderMaps() {
        const grid = document.getElementById('mapGrid');
        if (!grid) return;

        grid.innerHTML = state.maps.map(map => `
            <button type="button" class="map-card ${map.status}" data-map-name="${escapeHtml(map.name)}" aria-pressed="${map.status === 'picked'}">
                ${escapeHtml(map.name)}
                ${map.status === 'picked' ? '<span class="map-status">Обрана</span>' : ''}
            </button>
        `).join('');
    }

    function renderChat() {
        const chatBox = document.getElementById('chatBox');
        if (!chatBox) return;

        chatBox.innerHTML = state.chat.map(message => `
            <div class="chat-msg${message.mine ? ' mine' : ''}">
                <div class="chat-meta"><strong>${escapeHtml(message.author)}</strong><span>${escapeHtml(message.time)}</span></div>
                <div>${escapeHtml(message.text)}</div>
            </div>
        `).join('');
        chatBox.scrollTop = chatBox.scrollHeight;
    }

    function renderLeaderboard() {
        const body = document.getElementById('leaderboardBody');
        if (!body) return;

        const players = [...state.leaderboard].sort((a, b) => b.elo - a.elo);
        body.innerHTML = players.map((player, index) => `
            <tr>
                <td>${index + 1}</td>
                <td>${escapeHtml(player.nick)}</td>
                <td><span class="${getLevelClass(player.elo)}">${getLevelNumber(player.elo)}</span></td>
                <td>${player.elo}</td>
                <td>${player.matches ? Math.round(player.wins / player.matches * 100) : 0}%</td>
            </tr>
        `).join('');
    }

    function renderTeams() {
        const list = document.getElementById('teamsList');
        if (!list) return;

        list.innerHTML = state.teams.map(team => `
            <div class="list-item">
                <div><strong>${escapeHtml(team.name)}</strong> <span class="pill esports">${escapeHtml(team.tag)}</span></div>
                <div class="row"><span>${team.members} гравців</span><span class="elo-badge">${team.elo} ELO</span></div>
            </div>
        `).join('');
    }

    function renderTournaments() {
        const list = document.getElementById('tournamentsList');
        if (!list) return;

        list.innerHTML = state.tournaments.map(tournament => `
            <div class="list-item">
                <div><strong>${escapeHtml(tournament.title)}</strong><div class="sub">${escapeHtml(tournament.prize)}</div></div>
                <div class="row"><span class="pill ${tournament.status === 'LIVE' ? 'live' : 'esports'}">${escapeHtml(tournament.status)}</span><span>${escapeHtml(tournament.teams)} команд</span></div>
            </div>
        `).join('');
    }

    function renderHeader() {
        const user = window.currentUser;
        const nick = document.getElementById('headerNick');
        const elo = document.getElementById('headerElo');
        const admin = document.getElementById('headerAdminBadge');
        const login = document.getElementById('loginBtn');
        const logout = document.getElementById('logoutBtn');

        if (nick) nick.textContent = user?.nickname || 'Гість';
        if (elo) elo.textContent = `${user?.elo ?? window.LR_CONFIG?.defaultElo ?? 500} ELO`;
        admin?.classList.toggle('hidden', !user?.isAdmin);
        login?.classList.toggle('hidden', Boolean(user));
        logout?.classList.toggle('hidden', !user);
    }

    function setLobbyMessage(message, isError = false) {
        const status = document.getElementById('lobbyStatus');
        if (!status) return;
        status.textContent = message;
        status.className = `msg ${isError ? 'error' : 'ok'}`;
    }

    function resetLobby() {
        window.clearTimeout(state.searchTimer);
        state.searching = false;
        state.maps.forEach(map => { map.status = 'available'; });
        renderMaps();
        const button = document.getElementById('findMatchBtn');
        if (button) button.textContent = 'Знайти матч';
        setLobbyMessage('Лобі скинуто.');
    }

    function findMatch() {
        if (state.searching) {
            window.clearTimeout(state.searchTimer);
            state.searching = false;
            document.getElementById('findMatchBtn').textContent = 'Знайти матч';
            setLobbyMessage('Пошук матчу скасовано.', true);
            return;
        }

        state.searching = true;
        document.getElementById('findMatchBtn').textContent = 'Скасувати пошук';
        setLobbyMessage('Шукаємо суперника...');
        state.searchTimer = window.setTimeout(() => {
            state.searching = false;
            const button = document.getElementById('findMatchBtn');
            if (button) button.textContent = 'Знайти матч';
            const selectedMap = state.maps.find(map => map.status === 'picked');
            setLobbyMessage(`Матч знайдено${selectedMap ? ` на мапі ${selectedMap.name}` : ''}!`);
        }, 1800);
    }

    function switchTab(tabName) {
        const panel = document.getElementById(`tab-${tabName}`);
        const tab = [...document.querySelectorAll('#mainTabs .tab-btn[data-tab]')]
            .find(button => button.dataset.tab === tabName);
        if (!panel || !tab) return;

        document.querySelectorAll('#mainTabs .tab-btn[data-tab]').forEach(button => {
            button.classList.toggle('active', button === tab);
        });
        document.querySelectorAll('.container > section[id^="tab-"]').forEach(section => {
            section.classList.toggle('hidden', section !== panel);
        });
    }

    function bindEvents() {
        document.getElementById('mainTabs')?.addEventListener('click', event => {
            const target = event.target;
            if (!(target instanceof Element)) return;
            const tab = target.closest('.tab-btn[data-tab]');
            if (tab) switchTab(tab.dataset.tab);
        });

        document.getElementById('mapGrid')?.addEventListener('click', event => {
            const target = event.target;
            if (!(target instanceof Element)) return;
            const card = target.closest('.map-card[data-map-name]');
            if (!card || state.searching) return;

            const selected = state.maps.find(map => map.name === card.dataset.mapName);
            if (!selected) return;
            state.maps.forEach(map => { map.status = map === selected && selected.status !== 'picked' ? 'picked' : 'available'; });
            renderMaps();
        });

        document.getElementById('findMatchBtn')?.addEventListener('click', findMatch);
        document.getElementById('resetLobbyBtn')?.addEventListener('click', resetLobby);
        document.getElementById('loginBtn')?.addEventListener('click', () => window.openAuthModal?.());
        document.getElementById('logoutBtn')?.addEventListener('click', () => window.logoutLigaUser?.());

        document.getElementById('chatForm')?.addEventListener('submit', event => {
            event.preventDefault();
            const input = document.getElementById('chatInput');
            const text = input.value.trim();
            const maxLength = window.LR_CONFIG?.maxChatMessageLength || 300;
            if (!text) return;
            if (text.length > maxLength) {
                input.setCustomValidity(`Максимум ${maxLength} символів.`);
                input.reportValidity();
                return;
            }
            input.setCustomValidity('');
            state.chat.push({
                author: window.currentUser?.nickname || 'Гість',
                text,
                time: new Date().toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' }),
                mine: true
            });
            input.value = '';
            renderChat();
        });
    }

    function init() {
        bindEvents();
        renderMaps();
        renderChat();
        renderLeaderboard();
        renderTeams();
        renderTournaments();
        renderHeader();
        switchTab(document.querySelector('#mainTabs .tab-btn.active')?.dataset.tab || 'matches');
    }

    window.addEventListener('lr:user-updated', renderHeader);
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})();
