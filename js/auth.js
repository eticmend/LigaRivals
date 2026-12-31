/* ============================================
   LIGA RIVALS — AUTH & SESSION
   ============================================ */

(function initLigaAuth() {
    const cfg = window.LR_CONFIG || {};
    const utils = window.LR_UTILS || {};
    const SESSION_KEY = cfg.storageKeys?.session || 'lr_session_v1';
    const ADMIN_FLAG_KEY = cfg.storageKeys?.adminFlag || 'lr_is_admin';
    const ADMIN_NICKS = (cfg.adminNicks || ['eticmend']).map(n => String(n).toLowerCase());

    function checkIsAdmin(nickname) {
        if (localStorage.getItem(ADMIN_FLAG_KEY) === 'true') return true;
        return ADMIN_NICKS.includes(String(nickname || '').trim().toLowerCase());
    }

    function loadSession() {
        const saved = utils.loadJSON ? utils.loadJSON(SESSION_KEY, null) : null;
        if (!saved || !saved.nickname) return null;
        return {
            nickname: saved.nickname,
            elo: Number.isFinite(saved.elo) ? saved.elo : (cfg.defaultElo || 500),
            matches: Number.isFinite(saved.matches) ? saved.matches : 0,
            wins: Number.isFinite(saved.wins) ? saved.wins : 0,
            team: saved.team || '',
            isAdmin: checkIsAdmin(saved.nickname)
        };
    }

    function saveSession(user) {
        if (!utils.saveJSON) return;
        if (!user) {
            localStorage.removeItem(SESSION_KEY);
            return;
        }
        utils.saveJSON(SESSION_KEY, {
            nickname: user.nickname,
            elo: user.elo,
            matches: user.matches,
            wins: user.wins,
            team: user.team || ''
        });
    }

    function notifyUserUpdated() {
        window.dispatchEvent(new CustomEvent('lr:user-updated', { detail: window.currentUser }));
    }

    function setCurrentUser(user) {
        window.currentUser = user ? { ...user, isAdmin: checkIsAdmin(user.nickname) } : null;
        saveSession(window.currentUser);
        notifyUserUpdated();
    }

    function ensureModal() {
        if (document.getElementById('lrAuthModal')) return;

        const modal = document.createElement('div');
        modal.id = 'lrAuthModal';
        modal.className = 'hidden';
        modal.style.cssText = [
            'position:fixed',
            'inset:0',
            'background:rgba(4,7,13,0.78)',
            'backdrop-filter:blur(8px)',
            'display:flex',
            'align-items:center',
            'justify-content:center',
            'padding:16px',
            'z-index:10000'
        ].join(';');

        modal.innerHTML = `
            <div class="card" style="width:100%;max-width:400px;margin:0;">
                <h2>Вхід у Liga Rivals</h2>
                <div class="sub">Введи нікнейм для сесії (за потреби — стартовий ELO).</div>
                <form id="lrAuthForm" class="col">
                    <input type="text" id="lrAuthNick" placeholder="Нікнейм (напр. eticmend)" required>
                    <input type="number" id="lrAuthElo" placeholder="ELO (за замовчуванням 500)" min="100" max="4000">
                    <div class="row">
                        <button type="submit">Увійти</button>
                        <button type="button" class="secondary" id="lrAuthClose">Скасувати</button>
                    </div>
                    <div class="msg" id="lrAuthMsg"></div>
                </form>
            </div>
        `;

        document.body.appendChild(modal);

        document.getElementById('lrAuthClose')?.addEventListener('click', () => {
            modal.classList.add('hidden');
        });

        modal.addEventListener('click', e => {
            if (e.target === modal) modal.classList.add('hidden');
        });

        document.getElementById('lrAuthForm')?.addEventListener('submit', async e => {
            e.preventDefault();
            const nick = document.getElementById('lrAuthNick')?.value.trim();
            const rawElo = Number(document.getElementById('lrAuthElo')?.value);
            const msgEl = document.getElementById('lrAuthMsg');

            if (!nick) {
                if (msgEl) {
                    msgEl.textContent = 'Вкажи нікнейм.';
                    msgEl.className = 'msg error';
                }
                return;
            }

            let profileData = null;
            if (window.supabaseClient) {
                try {
                    const { data } = await window.supabaseClient
                        .from('profiles')
                        .select('nickname, elo, matches, wins, team')
                        .eq('nickname', nick)
                        .maybeSingle();
                    profileData = data;
                } catch {
                    // Fallback до локальної сесії, якщо таблиця ще не створена
                }
            }

            const user = {
                nickname: profileData?.nickname || nick,
                elo: Number.isFinite(profileData?.elo)
                    ? profileData.elo
                    : (Number.isFinite(rawElo) && rawElo > 0 ? rawElo : (cfg.defaultElo || 500)),
                matches: profileData?.matches ?? 0,
                wins: profileData?.wins ?? 0,
                team: profileData?.team || '',
                isAdmin: checkIsAdmin(nick)
            };

            setCurrentUser(user);
            modal.classList.add('hidden');
        });
    }

    window.openAuthModal = function openAuthModal() {
        ensureModal();
        const modal = document.getElementById('lrAuthModal');
        const nickInput = document.getElementById('lrAuthNick');
        const msgEl = document.getElementById('lrAuthMsg');
        if (msgEl) {
            msgEl.textContent = '';
            msgEl.className = 'msg';
        }
        if (nickInput) nickInput.value = window.currentUser?.nickname || '';
        modal?.classList.remove('hidden');
        nickInput?.focus();
    };

    window.logoutLigaUser = async function logoutLigaUser() {
        if (window.supabaseClient?.auth?.signOut) {
            try {
                await window.supabaseClient.auth.signOut();
            } catch {
                // Ігноруємо, якщо анонімна сесія
            }
        }
        setCurrentUser(null);
    };

    window.updateLigaUser = function updateLigaUser(updates) {
        if (!window.currentUser || !updates || typeof updates !== 'object') return false;
        setCurrentUser({ ...window.currentUser, ...updates });
        return true;
    };

    window.currentUser = loadSession();

    document.addEventListener('DOMContentLoaded', () => {
        ensureModal();
        document.getElementById('logoutBtn')?.addEventListener('click', () => {
            window.logoutLigaUser();
        });
        notifyUserUpdated();
    });
})();
