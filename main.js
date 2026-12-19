const tg = window.Telegram?.WebApp;
if (tg) {
    tg.ready();
    tg.expand();
    document.documentElement.dataset.theme = tg.colorScheme || "light";
} else if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
    document.documentElement.dataset.theme = "dark";
}

const state = {
    me: null,
    groups: [],
    group: null,
    section: "reminders",
    tab: "incoming",
    groupFilter: "all",
    groupsExpanded: false,
    screen: "home",
    selected: null,
    reels: [],
    error: "",
    notice: "",
};

const appEl = document.getElementById("app");
const titleEl = document.getElementById("screenTitle");
const subtitleEl = document.getElementById("screenSubtitle");
const backBtn = document.getElementById("backBtn");

function apiBase() {
    return (window.EVENTOR_CONFIG && window.EVENTOR_CONFIG.apiBase) || "";
}

function initData() {
    return tg?.initData || window.EVENTOR_TEST_INIT_DATA || "";
}

function startParam() {
    const params = new URLSearchParams(window.location.search);
    return tg?.initDataUnsafe?.start_param || window.EVENTOR_TEST_START_PARAM || params.get("startapp") || params.get("tgWebAppStartParam") || "";
}

async function api(path, options = {}) {
    const headers = {
        "Content-Type": "application/json",
        Authorization: `tma ${initData()}`,
        ...(options.headers || {}),
    };
    const response = await fetch(`${apiBase()}${path}`, { ...options, headers });
    const text = await response.text();
    const data = text ? JSON.parse(text) : null;
    if (!response.ok) {
        const detail = data?.detail || "Не удалось выполнить запрос";
        throw new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
    }
    return data;
}

function formatDate(value) {
    return new Date(value).toLocaleString("ru-RU", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Europe/Moscow",
    });
}

function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

function moscowDeadline(value) {
    return `${value}:00+03:00`;
}

function setHeader(title, subtitle = "") {
    titleEl.textContent = title;
    subtitleEl.textContent = subtitle;
    backBtn.classList.toggle("hidden", state.screen === "home");
}

function showError(message) {
    state.error = message;
    render();
}

function groupByTelegramId(telegramId) {
    return state.groups.find((group) => String(group.telegram_id) === String(telegramId));
}

async function bootstrap() {
    if (!initData()) {
        appEl.innerHTML = `<p class="empty">Откройте приложение из Telegram.</p>`;
        return;
    }
    try {
        state.me = await api("/me");
        state.groups = await api("/groups");
        const param = startParam();
        if (param.startsWith("group_")) {
            const group = groupByTelegramId(param.replace("group_", ""));
            if (group) {
                state.group = group;
                state.section = "reminders";
                state.tab = "reminders";
            }
        }
        await render();
    } catch (error) {
        appEl.innerHTML = `<p class="error">${escapeHtml(error.message)}</p>`;
    }
}

async function render() {
    if (state.screen === "home") return renderHome();
    if (state.screen === "notification") return renderNotification();
    if (state.screen === "fundraising") return renderFundraising();
    if (state.screen === "reel") return renderReel();
    if (state.screen === "create-notification") return renderCreateNotification();
    if (state.screen === "create-fundraising") return renderCreateFundraising();
}

function groupFilterChips(includePersonal = false) {
    const chips = [
        `<button class="chip ${state.groupFilter === "all" ? "active" : ""}" data-group="all">Все беседы</button>`,
    ];
    if (includePersonal) {
        chips.push(`<button class="chip ${state.groupFilter === "personal" ? "active" : ""}" data-group="personal">Личный чат</button>`);
    }
    chips.push(...state.groups.map((group) =>
        `<button class="chip ${String(state.groupFilter) === String(group.id) ? "active" : ""}" data-group="${group.id}">${escapeHtml(group.name)}</button>`
    ));
    return `<div class="chips-block">
        <div class="chips ${state.groupsExpanded ? "" : "collapsed"}" id="groupChips">${chips.join("")}</div>
        <button type="button" class="chips-toggle hidden" id="groupsToggle">${state.groupsExpanded ? "Свернуть" : "Ещё"}</button>
    </div>`;
}

async function renderHome() {
    const inGroup = Boolean(state.group);
    setHeader(
        inGroup ? state.group.name : `Привет, ${state.me.first_name || "друг"}`,
        inGroup ? "Беседа" : "Все ваши беседы",
    );

    const sections = inGroup
        ? [["reminders", "Напоминания"], ["funds", "Сборы"], ["reels", "Рилсы"], ["members", "Участники"]]
        : [["reminders", "Напоминания"], ["funds", "Сборы"], ["reels", "Рилсы"]];

    let body = "";
    if (state.error) body += `<p class="error">${escapeHtml(state.error)}</p>`;
    if (state.notice) body += `<p class="notice">${escapeHtml(state.notice)}</p>`;
    state.error = "";
    state.notice = "";

    body += `<div class="tabs sections ${inGroup ? "group-sections" : ""}">${sections.map(([id, label]) =>
        `<button class="tab ${state.section === id ? "active" : ""}" data-section="${id}">${label}</button>`
    ).join("")}</div>`;

    if (state.section === "reminders" && !inGroup) {
        body += `<div class="tabs subtabs">
            <button class="tab ${state.tab === "incoming" ? "active" : ""}" data-tab="incoming">Для меня</button>
            <button class="tab ${state.tab === "outgoing" ? "active" : ""}" data-tab="outgoing">От меня</button>
        </div>`;
    }

    if (!inGroup && state.section !== "members" && state.section !== "reels") {
        body += groupFilterChips();
    }

    if (state.section === "reminders") {
        body += `<div class="actions"><button id="newReminder">Новое напоминание</button></div>`;
    }
    if (state.section === "funds") {
        body += `<div class="actions"><button id="newFund">Новый сбор</button></div>`;
    }

    if (!inGroup && state.section === "reels") {
        body += groupFilterChips(true);
    }

    try {
        if (state.section === "members") {
            body += state.group.users.map((user) =>
                `<div class="person">${escapeHtml(user.first_name || "Участник")} ${user.telegram_name ? "@" + escapeHtml(user.telegram_name) : ""}</div>`
            ).join("") || `<p class="empty">Пока нет участников</p>`;
        } else if (state.section === "funds") {
            const query = currentGroupId() ? `?group_id=${currentGroupId()}` : "";
            const funds = await api(`/fundraisings${query}`);
            body += funds.length ? funds.map(fundCard).join("") : `<p class="empty">Сборов пока нет</p>`;
        } else if (state.section === "reels") {
            const reels = await api(`/reels${reelQuery()}`);
            state.reels = reels;
            body += reels.length ? reels.map(reelCard).join("") : `<p class="empty">Отправленных рилсов пока нет</p>`;
        } else {
            const params = new URLSearchParams();
            if (!inGroup) params.set("role", state.tab === "outgoing" ? "outgoing" : "incoming");
            if (currentGroupId()) params.set("group_id", currentGroupId());
            const notifications = await api(`/notifications?${params.toString()}`);
            body += notifications.length ? notifications.map(notificationCard).join("") : `<p class="empty">Напоминаний пока нет</p>`;
        }
    } catch (error) {
        body += `<p class="error">${escapeHtml(error.message)}</p>`;
    }

    appEl.innerHTML = body;
    bindHome();
}

function currentGroupId() {
    if (state.group) return state.group.id;
    if (state.groupFilter !== "all" && state.groupFilter !== "personal") return state.groupFilter;
    return null;
}

function reelQuery() {
    if (state.group) return `?group_id=${state.group.id}`;
    if (state.groupFilter === "personal") return "?personal=true";
    if (state.groupFilter !== "all") return `?group_id=${state.groupFilter}`;
    return "";
}

function notificationCard(item) {
    return `<article class="card card-reminder ${item.active ? "" : "inactive"}" data-notification="${item.id}">
        <div class="card-header">
            <span class="card-title">${escapeHtml(item.message)}</span>
            <span class="badge ${item.active ? "hot" : "muted"}">${item.active ? "активно" : "закрыто"}</span>
        </div>
        <div class="meta">${escapeHtml(item.from_user_name)} → ${escapeHtml(item.to_user_name)}${item.to_group_name ? " · " + escapeHtml(item.to_group_name) : ""}</div>
        <div class="meta">До ${formatDate(item.deadline)}</div>
    </article>`;
}

function reelCard(item) {
    return `<article class="card card-reel" data-reel="${item.id}">
        <div class="card-header">
            <span class="card-title reel-link">${escapeHtml(item.url)}</span>
        </div>
        <div class="meta">${escapeHtml(item.user_name || "Участник")} · ${escapeHtml(item.group_name || "Личный чат")}</div>
        <div class="meta">${formatDate(item.sent_at)}</div>
    </article>`;
}

function fundCard(item) {
    const progress = item.participant_count ? Math.round((item.paid_count / item.participant_count) * 100) : 0;
    return `<article class="card card-fund ${item.active ? "" : "inactive"}" data-fundraising="${item.id}">
        <div class="card-header">
            <span class="card-title">${escapeHtml(item.title)}</span>
            <span class="badge ${item.active ? "ok" : "muted"}">${item.paid_count}/${item.participant_count}</span>
        </div>
        <div class="meta">${escapeHtml(item.to_group_name)} · ${escapeHtml(item.from_user_name)}</div>
        <div class="progress"><span style="width:${progress}%"></span></div>
    </article>`;
}

function bindHome() {
    appEl.querySelectorAll("[data-section]").forEach((button) => {
        button.onclick = () => {
            state.section = button.dataset.section;
            if (state.section !== "reels" && state.groupFilter === "personal") {
                state.groupFilter = "all";
            }
            render();
        };
    });
    appEl.querySelectorAll("[data-tab]").forEach((button) => {
        button.onclick = () => {
            state.tab = button.dataset.tab;
            render();
        };
    });
    appEl.querySelectorAll("[data-group]").forEach((button) => {
        button.onclick = () => {
            state.groupFilter = button.dataset.group;
            render();
        };
    });
    appEl.querySelectorAll("[data-notification]").forEach((card) => {
        card.onclick = () => openNotification(card.dataset.notification);
    });
    appEl.querySelectorAll("[data-fundraising]").forEach((card) => {
        card.onclick = () => openFundraising(card.dataset.fundraising);
    });
    appEl.querySelectorAll("[data-reel]").forEach((card) => {
        card.onclick = () => openReel(card.dataset.reel);
    });
    bindGroupChipsCollapse();
    const newReminder = document.getElementById("newReminder");
    const newFund = document.getElementById("newFund");
    if (newReminder) newReminder.onclick = () => { state.screen = "create-notification"; render(); };
    if (newFund) newFund.onclick = () => { state.screen = "create-fundraising"; render(); };
}

async function openNotification(id) {
    state.selected = await api(`/notifications/${id}`);
    state.screen = "notification";
    render();
}

async function openFundraising(id) {
    state.selected = await api(`/fundraisings/${id}`);
    state.screen = "fundraising";
    render();
}

function bindGroupChipsCollapse() {
    const chips = document.getElementById("groupChips");
    const toggle = document.getElementById("groupsToggle");
    if (!chips || !toggle) return;
    const overflowing = chips.scrollHeight > chips.clientHeight + 2;
    toggle.classList.toggle("hidden", !overflowing && !state.groupsExpanded);
    toggle.onclick = () => {
        state.groupsExpanded = !state.groupsExpanded;
        render();
    };
}

async function openReel(id) {
    const cached = state.reels.find((item) => String(item.id) === String(id));
    state.selected = cached || await api(`/reels/${id}`);
    state.screen = "reel";
    render();
}

function openReelUrl(url) {
    if (tg?.openLink) tg.openLink(url);
    else window.open(url, "_blank", "noopener");
}

function renderReel() {
    const item = state.selected;
    setHeader("Рилс", item.group_name || "Личный чат");
    appEl.innerHTML = `
        <div class="card card-reel">
            <p><a class="card-title reel-link" href="${escapeHtml(item.url)}" id="reelOpenLink">${escapeHtml(item.url)}</a></p>
            <p class="meta">${escapeHtml(item.user_name || "Участник")} · ${escapeHtml(item.group_name || "Личный чат")}</p>
            <p class="meta">${formatDate(item.sent_at)}</p>
        </div>
        <button id="resendReel">Отправить снова</button>
        ${state.notice ? `<p class="notice">${escapeHtml(state.notice)}</p>` : ""}
        ${state.error ? `<p class="error">${escapeHtml(state.error)}</p>` : ""}
    `;
    state.notice = "";
    const link = document.getElementById("reelOpenLink");
    if (link) {
        link.onclick = (event) => {
            event.preventDefault();
            openReelUrl(item.url);
        };
    }
    document.getElementById("resendReel").onclick = async () => {
        try {
            await api(`/reels/${item.id}/resend`, { method: "POST" });
            state.error = "";
            state.notice = "Рилс отправляется снова";
            render();
        } catch (error) {
            showError(error.message);
        }
    };
}

function renderNotification() {
    const item = state.selected;
    setHeader("Напоминание", item.active ? "Активно" : "Закрыто");
    appEl.innerHTML = `
        <div class="card card-reminder ${item.active ? "" : "inactive"}">
            <p>${escapeHtml(item.message)}</p>
            <p class="meta">От ${escapeHtml(item.from_user_name)} для ${escapeHtml(item.to_user_name)}</p>
            <p class="meta">${item.type === "GROUP" ? "В беседе" : "Личное"}${item.to_group_name ? " · " + escapeHtml(item.to_group_name) : ""}</p>
            <p class="meta">До ${formatDate(item.deadline)}</p>
        </div>
        ${item.can_mark_done ? `<button id="doneBtn">Готово</button>` : ""}
        ${state.error ? `<p class="error">${escapeHtml(state.error)}</p>` : ""}
    `;
    const doneBtn = document.getElementById("doneBtn");
    if (doneBtn) {
        doneBtn.onclick = async () => {
            try {
                state.selected = await api(`/notifications/${item.id}/done`, { method: "POST" });
                state.error = "";
                render();
            } catch (error) {
                showError(error.message);
            }
        };
    }
}

function renderFundraising() {
    const item = state.selected;
    setHeader(item.title, item.active ? "Сбор открыт" : "Сбор закрыт");
    appEl.innerHTML = `
        <div class="card card-fund ${item.active ? "" : "inactive"}">
            <p>${escapeHtml(item.description || "")}</p>
            <p class="meta">${escapeHtml(item.to_group_name)} · ${escapeHtml(item.from_user_name)}</p>
            <p class="meta">${item.paid_count}/${item.participant_count} отметили оплату</p>
            <div class="progress"><span style="width:${item.participant_count ? Math.round((item.paid_count / item.participant_count) * 100) : 0}%"></span></div>
        </div>
        ${item.participants.map((person) => `
            <div class="person">
                <span>${person.paid ? "✅" : "❌"} ${escapeHtml(person.first_name || "Участник")}</span>
                ${person.can_toggle ? `<button class="secondary" data-paid="${person.id}">${person.paid ? "Снять" : "Оплатил"}</button>` : ""}
            </div>
        `).join("")}
        ${state.error ? `<p class="error">${escapeHtml(state.error)}</p>` : ""}
    `;
    appEl.querySelectorAll("[data-paid]").forEach((button) => {
        button.onclick = async () => {
            try {
                state.selected = await api(`/fundraisings/${item.id}/participants/${button.dataset.paid}/paid`, {
                    method: "POST",
                    body: JSON.stringify({}),
                });
                state.error = "";
                render();
            } catch (error) {
                showError(error.message);
            }
        };
    });
}

function personalRecipientUsers() {
    const seen = new Set();
    const users = [];
    const sourceGroups = state.group ? [state.group] : state.groups;
    if (state.me) {
        users.push(state.me);
        seen.add(state.me.id);
    }
    for (const group of sourceGroups) {
        for (const user of group.users || []) {
            if (seen.has(user.id) || !user.has_started) continue;
            users.push(user);
            seen.add(user.id);
        }
    }
    return users;
}

function renderCreateNotification() {
    setHeader("Новое напоминание");
    const lockedGroup = state.group;
    const groupOptions = state.groups.map((group) =>
        `<option value="${group.id}" ${lockedGroup && lockedGroup.id === group.id ? "selected" : ""}>${escapeHtml(group.name)}</option>`
    ).join("");
    appEl.innerHTML = `<div class="panel">
        <label>Тип</label>
        <select id="notifType">
            <option value="PERSONAL">Личное</option>
            <option value="GROUP">В беседу</option>
        </select>
        <div id="notifGroupWrap" class="hidden">
            <label>Беседа</label>
            <select id="notifGroup">${groupOptions}</select>
        </div>
        <label>Кому</label>
        <select id="notifUser"></select>
        <label>Текст</label>
        <textarea id="notifMessage" placeholder="О чем напомнить"></textarea>
        <label>Дата и время</label>
        <input id="notifDeadline" type="datetime-local"/>
        <div class="actions"><button id="saveNotif">Создать</button></div>
        ${state.error ? `<p class="error">${escapeHtml(state.error)}</p>` : ""}
    </div>`;
    const typeSelect = document.getElementById("notifType");
    const groupWrap = document.getElementById("notifGroupWrap");
    const groupSelect = document.getElementById("notifGroup");
    const selectedGroupId = () => lockedGroup ? String(lockedGroup.id) : groupSelect.value;
    const fillUsers = () => {
        const isPersonal = typeSelect.value === "PERSONAL";
        const users = isPersonal
            ? personalRecipientUsers()
            : (state.groups.find((item) => String(item.id) === selectedGroupId())?.users || []);
        document.getElementById("notifUser").innerHTML = users.map((user) =>
            `<option value="${user.id}" ${state.me && user.id === state.me.id ? "selected" : ""}>${escapeHtml(user.first_name || "Участник")}${state.me && user.id === state.me.id ? " (это вы)" : ""}</option>`
        ).join("");
    };
    const syncTypeFields = () => {
        const isGroup = typeSelect.value === "GROUP";
        groupWrap.classList.toggle("hidden", !isGroup || Boolean(lockedGroup));
        fillUsers();
    };
    typeSelect.onchange = syncTypeFields;
    if (groupSelect) groupSelect.onchange = fillUsers;
    syncTypeFields();
    document.getElementById("saveNotif").onclick = async () => {
        try {
            const deadline = document.getElementById("notifDeadline").value;
            const type = typeSelect.value;
            await api("/notifications", {
                method: "POST",
                body: JSON.stringify({
                    type,
                    group_id: type === "GROUP" ? Number(selectedGroupId()) : null,
                    to_user_id: Number(document.getElementById("notifUser").value),
                    message: document.getElementById("notifMessage").value,
                    deadline: moscowDeadline(deadline),
                }),
            });
            state.screen = "home";
            state.section = "reminders";
            state.error = "";
            render();
        } catch (error) {
            showError(error.message);
        }
    };
}

function renderCreateFundraising() {
    setHeader("Новый сбор");
    const lockedGroup = state.group;
    const groupOptions = state.groups.map((group) =>
        `<option value="${group.id}" ${lockedGroup && lockedGroup.id === group.id ? "selected" : ""}>${escapeHtml(group.name)}</option>`
    ).join("");
    appEl.innerHTML = `<div class="panel">
        ${lockedGroup ? "" : `<label>Беседа</label><select id="fundGroup">${groupOptions}</select>`}
        <label>Название</label>
        <input id="fundTitle" maxlength="120"/>
        <label>Описание</label>
        <textarea id="fundDescription" maxlength="1000"></textarea>
        <label>Участники</label>
        <div id="fundPeople"></div>
        <div class="actions"><button id="saveFund">Создать</button></div>
        ${state.error ? `<p class="error">${escapeHtml(state.error)}</p>` : ""}
    </div>`;
    const groupSelect = document.getElementById("fundGroup");
    const selectedGroupId = () => lockedGroup ? String(lockedGroup.id) : groupSelect.value;
    const fillPeople = () => {
        const group = state.groups.find((item) => String(item.id) === selectedGroupId());
        document.getElementById("fundPeople").innerHTML = (group?.users || []).map((user) => `
            <label class="choice">
                <input type="checkbox" value="${user.id}" checked/>
                ${escapeHtml(user.first_name || "Участник")}
            </label>
        `).join("");
    };
    if (groupSelect) groupSelect.onchange = fillPeople;
    fillPeople();
    document.getElementById("saveFund").onclick = async () => {
        try {
            const participant_ids = [...document.querySelectorAll("#fundPeople input:checked")].map((input) => Number(input.value));
            await api("/fundraisings", {
                method: "POST",
                body: JSON.stringify({
                    group_id: Number(selectedGroupId()),
                    title: document.getElementById("fundTitle").value,
                    description: document.getElementById("fundDescription").value,
                    participant_ids,
                }),
            });
            state.screen = "home";
            state.section = "funds";
            state.error = "";
            render();
        } catch (error) {
            showError(error.message);
        }
    };
}

backBtn.onclick = () => {
    state.screen = "home";
    state.selected = null;
    state.error = "";
    state.notice = "";
    render();
};

bootstrap();
