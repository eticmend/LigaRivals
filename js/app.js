(function initLigaApp() {
    const MAPS = ['Arena', 'Backrooms', 'Bridge', 'Construction', 'Crossroads', 'Docks', 'Onyx', 'Station'];

    const state = {
        maps: MAPS.map(name => ({ name, status: 'available' })), // available | banned | picked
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

    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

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
        if (elo >= 75
