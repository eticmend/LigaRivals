(function initLigaProfile() {
    const utils = window.LR_UTILS || {};
    const config = window.LR_CONFIG || {};
    const SETTINGS_KEY = config.storageKeys?.settings || 'lr_settings_v1';
    const PRIZES_KEY = config.storageKeys?.prizes || 'lr_prizes_v1';
    const defaults = {
        nickname: '',
        avatarUrl: '',
        bio: 'Гравець Liga Rivals',
        accent: 'cyan',
        snow: true,
        notify: true
    };
    let settings = loadSettings();
    let prizes = loadPrizes();

    function escapeHtml(value) {
        return utils.escapeHtml ? utils.escapeHtml(value) : String(value ?? '');
    }

    function loadSettings() {
        const saved = utils.loadJSON?.(SETTINGS_KEY, {}) || {};
        return { ...defaults, ...saved };
    }

    function loadPrizes() {
        const saved = utils.loadJSON?.(PRIZES_KEY, []);
        return Array.isArray(saved) ? saved : [];
    }

    function persistSettings() {
        utils.saveJSON?.(SETTINGS_KEY, settings);
    }

    function persistPrizes() {
        utils.saveJSON?.(PRIZES_KEY, prizes);
        renderProfile();
        renderAdminPrizes();
    }

    function applySettings() {
        const accent = ['cyan', 'magenta', 'ny'].includes(settings.accent) ? settings.accent : 'cyan';
        document.documentElement.dataset.accent = accent;
        document.querySelector('.snow-container')?.classList.toggle('hidden', !settings.snow);

        const accentInput = document.getElementById('setAccent');
        const snowInput = document.getElementById('setSnow');
        const notifyInput = document.getElementById('setNotify');
        if (accentInput) accentInput.value = accent;
        if (snowInput) snowInput.checked = settings.snow !== false;
        if (notifyInput) notifyInput.checked = settings.notify !== false;
    }

    function getVisiblePrizes() {
        const nickname = String(window.currentUser?.nickname || settings.nickname || '').trim().toLowerCase();
        if (!nickname) return [];
        return prizes.filter(prize => {
            const recipient = String(prize.recipient || '').trim().toLowerCase();
            return recipient === 'all' || recipient === nickname;
        });
    }

    function renderProfile() {
        const user = window.currentUser;
        const nickname = user?.nickname || settings.nickname || 'Player';
        const elo = user?.elo ?? config.defaultElo ?? 500;
        const matches = user?.matches ?? 0;
        const wins = user?.wins ?? 0;
        const admin = Boolean(user?.isAdmin);
        const avatar = document.getElementById('profileAvatar');
        const avatarUrl = settings.avatarUrl && utils.isSafeUrl?.(settings.avatarUrl) ? settings.avatarUrl : '';

        const nickEl = document.getElementById('profileNick');
        if (nickEl) nickEl.textContent = nickname;
        const bioEl = document.getElementById('profileBio');
        if (bioEl) bioEl.textContent = settings.bio || defaults.bio;
        const eloEl = document.getElementById('profileEloBadge');
        if (eloEl) eloEl.textContent = `${elo} ELO`;
        document.getElementById('profileTeamPill').textContent = user?.team || 'Без команди';
        document.getElementById('profileAdminBadge')?.classList.toggle('hidden', !admin);
        document.getElementById('adminPrizePanel')?.classList.toggle('hidden', !admin);

        if (avatar) {
            avatar.textContent = nickname.slice(0, 2).toUpperCase();
            avatar.replaceChildren();
            if (avatarUrl) {
                const image = document.createElement('img');
                image.src = avatarUrl;
                image.alt = `Аватар ${nickname}`;
                avatar.appendChild(image);
            } else {
                avatar.textContent = nickname.slice(0, 2).toUpperCase();
            }
        }

        const matchesEl = document.getElementById('statMatches');
        const winsEl = document.getElementById('statWins');
        const winrateEl = document.getElementById('statWinrate');
        const prizesEl = document.getElementById('statPrizes');
        if (matchesEl) matchesEl.textContent = String(matches);
        if (winsEl) winsEl.textContent = String(wins);
        if (winrateEl) winrateEl.textContent = `${matches ? Math.round(wins / matches * 100) : 0}%`;
        const visiblePrizes = getVisiblePrizes();
        if (prizesEl) prizesEl.textContent = String(visiblePrizes.length);

        const prizeList = document.getElementById('myPrizesList');
        if (prizeList) {
            prizeList.innerHTML = visiblePrizes.length ? visiblePrizes.map(prize => `
                <div class="prize-card">
                    <div class="prize-top"><span class="prize-title">${escapeHtml(prize.title)}</span><span class="pill esports">${escapeHtml(prize.type)}</span></div>
                    ${prize.note ? `<div class="prize-meta">${escapeHtml(prize.note)}</div>` : ''}
                    <div class="prize-meta">${escapeHtml(prize.date || '')}</div>
                </div>
            `).join('') : '<div class="sub">Поки що нагород немає.</div>';
        }

        const nicknameInput = document.getElementById('setNickname');
        const avatarInput = document.getElementById('setAvatarUrl');
        const bioInput = document.getElementById('setBio');
        if (nicknameInput) nicknameInput.value = user?.nickname || settings.nickname || '';
        if (avatarInput) avatarInput.value = settings.avatarUrl || '';
        if (bioInput) bioInput.value = settings.bio || '';
    }

    function renderAdminPrizes() {
        const list = document.getElementById('adminPrizesList');
        if (!list) return;
        if (!window.currentUser?.isAdmin) {
            list.replaceChildren();
            return;
        }

        list.innerHTML = prizes.length ? prizes.map(prize => `
            <div class="list-item">
                <div><strong>${escapeHtml(prize.title)}</strong><div class="sub">${escapeHtml(prize.recipient)} · ${escapeHtml(prize.type)}</div></div>
                <button type="button" class="sm danger" data-remove-prize="${escapeHtml(prize.id)}">Видалити</button>
            </div>
        `).join('') : '<div class="sub">Призів ще немає.</div>';
    }

    function bindEvents() {
        document.getElementById('settingsForm')?.addEventListener('submit', event => {
            event.preventDefault();
            const nickname = document.getElementById('setNickname').value.trim();
            const avatarUrl = document.getElementById('setAvatarUrl').value.trim();
            const message = document.getElementById('settingsMsg');
            if (!nickname) return;
            if (avatarUrl && !utils.isSafeUrl?.(avatarUrl)) {
                message.textContent = 'Посилання на аватар має починатися з http:// або https://.';
                message.className = 'msg error';
                return;
            }

            settings = {
                ...settings,
                nickname,
                avatarUrl,
                bio: document.getElementById('setBio').value.trim() || defaults.bio,
                accent: document.getElementById('setAccent').value,
                snow: document.getElementById('setSnow').checked,
                notify: document.getElementById('setNotify').checked
            };
            if (window.currentUser && typeof window.updateLigaUser === 'function') {
                window.updateLigaUser({ nickname });
            }
            persistSettings();
            applySettings();
            renderProfile();
            message.textContent = 'Налаштування збережено.';
            message.className = 'msg ok';
        });

        document.getElementById('resetSettingsBtn')?.addEventListener('click', () => {
            settings = { ...defaults };
            persistSettings();
            applySettings();
            renderProfile();
            const message = document.getElementById('settingsMsg');
            if (message) {
                message.textContent = 'Налаштування скинуто.';
                message.className = 'msg ok';
            }
        });

        document.getElementById('addPrizeForm')?.addEventListener('submit', event => {
            event.preventDefault();
            const message = document.getElementById('prizeMsg');
            if (!window.currentUser?.isAdmin) {
                message.textContent = 'Додавати призи може лише адміністратор.';
                message.className = 'msg error';
                return;
            }

            const recipient = document.getElementById('prizeRecipient').value.trim();
            const title = document.getElementById('prizeTitle').value.trim();
            if (!recipient || !title) return;
            prizes.unshift({
                id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
                recipient,
                title,
                type: document.getElementById('prizeType').value,
                note: document.getElementById('prizeNote').value.trim(),
                date: new Date().toLocaleDateString('uk-UA')
            });
            persistPrizes();
            event.currentTarget.reset();
            message.textContent = 'Приз додано.';
            message.className = 'msg ok';
        });

        document.getElementById('adminPrizesList')?.addEventListener('click', event => {
            const target = event.target;
            if (!(target instanceof Element)) return;
            const button = target.closest('button[data-remove-prize]');
            if (!button || !window.currentUser?.isAdmin) return;
            prizes = prizes.filter(prize => prize.id !== button.dataset.removePrize);
            persistPrizes();
        });
    }

    function init() {
        applySettings();
        bindEvents();
        renderProfile();
        renderAdminPrizes();
    }

    window.addEventListener('lr:user-updated', () => {
        if (window.currentUser?.nickname) {
            settings.nickname = window.currentUser.nickname;
            persistSettings();
        }
        renderProfile();
        renderAdminPrizes();
    });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})();
