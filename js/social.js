/* ============================================
   LIGA RIVALS — SOCIAL, FRIENDS & PARTY
   ============================================ */

(function initLigaSocial() {
    const cfg = window.LR_CONFIG || {};
    const utils = window.LR_UTILS || {};
    const FRIENDS_KEY = cfg.storageKeys?.friends || 'lr_friends_v1';
    const PARTY_KEY = cfg.storageKeys?.party || 'lr_party_v1';

    const state = {
        friends: Array.isArray(utils.loadJSON?.(FRIENDS_KEY, null))
            ? utils.loadJSON(FRIENDS_KEY, [])
            : ['Денис', 'NeonAim'],
        party: Array.isArray(utils.loadJSON?.(PARTY_KEY, null))
            ? utils.loadJSON(PARTY_KEY, [])
            : []
    };

    function persist() {
        utils.saveJSON?.(FRIENDS_KEY, state.friends);
        utils.saveJSON?.(PARTY_KEY, state.party);
        window.dispatchEvent(new CustomEvent('lr:social-updated', {
            detail: { friends: [...state.friends], party: [...state.party] }
        }));
    }

    function ensureCurrentUserInParty() {
        const nick = window.currentUser?.nickname;
        if (!nick || nick === 'Гість') return;
        if (!state.party.includes(nick)) {
            state.party.unshift(nick);
            persist();
        }
    }

    function ensureSocialPanel() {
        const teamsTab = document.getElementById('tab-teams');
        if (!teamsTab || document.getElementById('lrSocialCard')) return;

        const card = document.createElement('div');
        card.id = 'lrSocialCard';
        card.className = 'card';
        card.style.marginTop = '16px';
        card.innerHTML = `
            <h2>Друзі та паті</h2>
            <div class="sub">Додавай гравців у друзі й збирай склад перед пошуком матчу.</div>

            <form id="lrAddFriendForm" class="row" style="margin-bottom: 14px;">
                <input type="text" id="lrFriendInput" placeholder="Нікнейм гравця..." required>
                <button type="submit" class="sm">Додати в друзі</button>
            </form>

            <div class="grid-2">
                <div>
                    <h3>Паті (до 5 гравців)</h3>
                    <div id="lrPartyList"></div>
                </div>
                <div>
                    <h3>Список друзів</h3>
                    <div id="lrFriendsList"></div>
                </div>
            </div>
        `;

        teamsTab.appendChild(card);

        document.getElementById('lrAddFriendForm')?.addEventListener('submit', e => {
            e.preventDefault();
            const input = document.getElementById('lrFriendInput');
            const nick = input?.value.trim();
            if (!nick) return;

            if (!state.friends.some(f => f.toLowerCase() === nick.toLowerCase())) {
                state.friends.push(nick);
                persist();
            }
            input.value = '';
            renderSocial();
        });

        card.addEventListener('click', e => {
            const btn = e.target.closest('button[data-social-action]');
            if (!btn) return;

            const action = btn.dataset.socialAction;
            const nick = btn.dataset.nick;
            if (!nick) return;

            if (action === 'invite') {
                if (!state.party.includes(nick) && state.party.length < 5) {
                    state.party.push(nick);
                    persist();
                }
            } else if (action === 'kick') {
                state.party = state.party.filter(p => p !== nick);
                persist();
            } else if (action === 'remove-friend') {
                state.friends = state.friends.filter(f => f !== nick);
                state.party = state.party.filter(p => p !== nick);
                persist();
            }

            renderSocial();
        });
    }

    function renderSocial() {
        const esc = utils.escapeHtml || (v => String(v ?? ''));
        const partyEl = document.getElementById('lrPartyList');
        const friendsEl = document.getElementById('lrFriendsList');

        if (partyEl) {
            partyEl.innerHTML = state.party.length
                ? state.party.map(nick => `
                    <div class="list-item">
                        <div>
                            <strong>${esc(nick)}</strong>
                            <span class="pill party">IN PARTY</span>
                        </div>
                        <button class="sm danger" type="button" data-social-action="kick" data-nick="${esc(nick)}">Прибрати</button>
                    </div>
                `).join('')
                : '<div class="sub">Паті порожнє. Запроси когось зі списку друзів.</div>';
        }

        if (friendsEl) {
            friendsEl.innerHTML = state.friends.length
                ? state.friends.map(nick => {
                    const inParty = state.party.includes(nick);
                    return `
                        <div class="list-item">
                            <div><strong>${esc(nick)}</strong></div>
                            <div class="row" style="gap: 6px;">
                                <button class="sm ${inParty ? 'secondary' : 'success'}" type="button" data-social-action="invite" data-nick="${esc(nick)}" ${inParty || state.party.length >= 5 ? 'disabled' : ''}>
                                    ${inParty ? 'У паті' : 'У паті'}
                                </button>
                                <button class="sm secondary" type="button" data-social-action="remove-friend" data-nick="${esc(nick)}">✕</button>
                            </div>
                        </div>
                    `;
                }).join('')
                : '<div class="sub">Друзів поки немає.</div>';
        }
    }

    window.LR_SOCIAL = {
        getFriends: () => [...state.friends],
        getParty: () => [...state.party],
        inviteToParty(nick) {
            if (!nick || state.party.includes(nick) || state.party.length >= 5) return false;
            state.party.push(nick);
            persist();
            renderSocial();
            return true;
        }
    };

    document.addEventListener('DOMContentLoaded', () => {
        ensureSocialPanel();
        ensureCurrentUserInParty();
        renderSocial();
    });

    window.addEventListener('lr:user-updated', () => {
        ensureCurrentUserInParty();
        renderSocial();
    });
})();
