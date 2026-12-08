/*
 * OldAccountCard - a Vencord user plugin for the "OldDiscord 2021" theme.
 * The old Discover search page (categories, one server per row), the Friends tabs and empty pictures
 * when you have nobody yet, and role colors in the permissions list.
 * The profile part (Settings > Profiles, cards) is its own plugin: OldProfileCard.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { disableStyle, enableStyle } from "@api/Styles";
import ErrorBoundary from "@components/ErrorBoundary";
import definePlugin from "@utils/types";
import { findByPropsLazy } from "@webpack";
import { createRoot, GuildRoleStore, NavigationRouter, React, RestAPI, SelectedGuildStore, showToast } from "@webpack/common";

import style from "./style.css?managed";

// Old Discord pictures (still on discord.com)
const OLD = (hash: string) => `https://discord.com/assets/${hash}.svg`;

// Discover page: Discord removes the category tabs (Home, Gaming...) on the search results page.
// The theme shows those tabs in the left menu, so we put a copy there; clicking one goes back and opens it.
const DISCOVER_DEFAULTS: Record<string, string[]> = {
    Servers: ["Home", "Gaming", "Music", "Entertainment", "Science & Tech", "Education", "Student Hubs"],
    Apps: ["Featured", "Games", "Entertainment", "Moderation and Tools", "Social", "Utilities"],
};
const discoverSeen: Record<string, string[]> = {};
const REAL_TAB = ".headerBar_Y0eJLL .tabs_uP9HND.top_6zZYhF:not(.vc-od-discover-cats) .tab_uP9HND";

function openCategory(back: HTMLElement, label: string) {
    back.click();
    let tries = 0;
    const timer = setInterval(() => {
        const tab = document.querySelector<HTMLElement>(`${REAL_TAB}[aria-label="${CSS.escape(label)}"]`);
        if (tab || ++tries > 60) {
            clearInterval(timer);
            tab?.click();
        }
    }, 50);
}

function syncDiscover() {
    const copy = document.querySelector<HTMLElement>(".vc-od-discover-cats");
    const nav = document.querySelector(".container_GQJi50 .nav_GQJi50");
    if (!nav) return void copy?.remove();

    const section = nav.querySelector(".selected_GQJi50")?.textContent?.trim() ?? "";
    const tabs = document.querySelectorAll(REAL_TAB);
    if (tabs.length) {
        discoverSeen[section] = Array.from(tabs, t => t.getAttribute("aria-label") ?? "").filter(Boolean);
        return void copy?.remove();
    }

    const bar = document.querySelector<HTMLElement>(".headerBar_Y0eJLL");
    const back = bar?.querySelector<HTMLElement>('[aria-label="Back"]');
    if (!bar || !back) return void copy?.remove();

    const labels = discoverSeen[section] ?? DISCOVER_DEFAULTS[section] ?? [];
    const key = section + "|" + labels.join("|");
    if (copy?.dataset.key === key && copy.parentElement === bar) return;
    copy?.remove();

    const list = document.createElement("div");
    list.className = "vc-od-discover-cats tabs_uP9HND top_6zZYhF";
    list.dataset.key = key;
    list.setAttribute("role", "tablist");
    for (const label of labels) {
        const item = document.createElement("div");
        item.className = "tab_uP9HND item_6zZYhF";
        item.setAttribute("role", "tab");
        item.setAttribute("aria-label", label);
        item.tabIndex = 0;
        const text = document.createElement("div");
        text.className = "itemText_6zZYhF";
        text.textContent = label;
        item.append(text);
        item.addEventListener("click", () => openCategory(back, label));
        item.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") openCategory(back, label); });
        list.append(item);
    }
    bar.append(list);
}

// ---------------------------------------------------------------------------------------------
// Discover search page in the old style: "N communities for ...", a big search box,
// category chips (All, Gaming, ...) and a list of servers with picture, icon, name and counts.
// Discord loads and unloads its own results while you scroll, so they can't be re-arranged with CSS;
// this shows its own list from the same Discord search, and the real search box still does the searching.
// ---------------------------------------------------------------------------------------------
interface FoundGuild {
    id: string; name: string; description: string | null; icon: string | null;
    splash: string | null; discovery_splash: string | null; features: string[];
    approximate_presence_count?: number; approximate_member_count?: number;
}
interface CategoryCount { id: string; count: number; }

let categoryNames: Record<string, string> | null = null;
async function loadCategoryNames() {
    if (categoryNames) return categoryNames;
    try {
        const { body } = await RestAPI.get({ url: "/discovery/categories", query: { locale: "en-US" } });
        categoryNames = {};
        for (const c of body ?? []) categoryNames[String(c.id)] = typeof c.name === "string" ? c.name : (c.name?.default ?? String(c.id));
    } catch {
        categoryNames = {};
    }
    return categoryNames;
}

const fmt = (n?: number) => (n ?? 0).toLocaleString("en-US");

function discordSearchInput() {
    return document.querySelector<HTMLInputElement>(".container_67Xl1N .headerBar_Y0eJLL .searchBar_B1ffsk input");
}

// Types into Discord's own (hidden) search box and presses Enter, so Discord runs the search
function runDiscordSearch(text: string) {
    const input = discordSearchInput();
    if (!input) return;
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    setValue.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, bubbles: true }));
}

function goBackFromSearch() {
    document.querySelector<HTMLElement>('.container_67Xl1N .headerBar_Y0eJLL [aria-label="Back"]')?.click();
}

// Discord's own "join as a preview" action (the same one its Discover cards use), so the client
// knows about the server before we open it. Opening an unknown server directly can crash Discord.
const GuildActions = findByPropsLazy("joinGuild");

async function openFoundGuild(g: FoundGuild) {
    try {
        await GuildActions.joinGuild(g.id, { lurker: true, source: "Guild Discovery" });
        NavigationRouter.transitionToGuild(g.id);
    } catch {
        showToast({ text: "Could not open this server preview", variant: "critical" });
    }
}

function splashUrl(g: FoundGuild) {
    if (g.discovery_splash) return `https://cdn.discordapp.com/discovery-splashes/${g.id}/${g.discovery_splash}.jpg?size=512`;
    if (g.splash) return `https://cdn.discordapp.com/splashes/${g.id}/${g.splash}.jpg?size=512`;
    return null;
}
function iconUrl(g: FoundGuild) {
    if (!g.icon) return null;
    return `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.${g.icon.startsWith("a_") ? "gif" : "webp"}?size=64`;
}

function SearchView({ query }: { query: string; }) {
    const [text, setText] = React.useState(query);
    const [category, setCategory] = React.useState("-1");
    const [names, setNames] = React.useState<Record<string, string>>(categoryNames ?? {});
    const [counts, setCounts] = React.useState<CategoryCount[]>([]);
    const [guilds, setGuilds] = React.useState<FoundGuild[]>([]);
    const [total, setTotal] = React.useState(0);
    const [state, setState] = React.useState<"loading" | "ready" | "error">("loading");
    const [more, setMore] = React.useState(false);
    const busy = React.useRef(false);
    const run = React.useRef(0);

    React.useEffect(() => { loadCategoryNames().then(n => setNames({ ...n })); }, []);
    React.useEffect(() => { setText(query); setCategory("-1"); }, [query]);

    async function load(offset: number) {
        if (busy.current && offset > 0) return;
        busy.current = true;
        const id = offset === 0 ? ++run.current : run.current;
        if (offset === 0) setState("loading");
        try {
            const q: Record<string, any> = { query, offset, limit: 12, with_counts: offset === 0 && category === "-1" };
            if (category !== "-1") q.category_id = category;
            const { body } = await RestAPI.get({ url: "/discoverable-guilds/search", query: q });
            if (id !== run.current) return;
            const list: FoundGuild[] = body?.guilds ?? [];
            setGuilds(old => offset === 0 ? list : [...old, ...list]);
            if (offset === 0) {
                if (body?.categories?.length && category === "-1") setCounts(body.categories);
                const count = category === "-1"
                    ? body?.total_count ?? list.length
                    : counts.find(c => c.id === category)?.count ?? body?.total_count ?? list.length;
                setTotal(count);
            }
            setMore(list.length === 12);
            setState("ready");
        } catch {
            if (id === run.current && offset === 0) setState("error");
        } finally {
            busy.current = false;
        }
    }

    React.useEffect(() => { load(0); }, [query, category]);

    function onScroll(e: React.UIEvent<HTMLDivElement>) {
        const el = e.currentTarget;
        if (more && state === "ready" && el.scrollTop + el.clientHeight > el.scrollHeight - 400) load(guilds.length);
    }

    const chips = counts.filter(c => c.id === "-1" || names[c.id]);

    return (
        <div className="vc-od-search-scroller" onScroll={onScroll}>
            <div className="vc-od-search-inner">
                <div className="vc-od-search-header">
                    <div className="vc-od-search-back" role="button" aria-label="Back" tabIndex={0} onClick={goBackFromSearch} />
                    <h2>{state === "loading" ? `Searching for "${query}"` : `${fmt(total)} communities for "${query}"`}</h2>
                </div>
                <div className="vc-od-search-box">
                    <input
                        value={text}
                        placeholder="Explore communities"
                        maxLength={100}
                        onChange={e => setText(e.currentTarget.value)}
                        onKeyDown={e => { if (e.key === "Enter" && text.trim()) runDiscordSearch(text.trim()); }}
                    />
                    {text && text !== query && <span className="vc-od-search-hint">"ENTER" to Search</span>}
                    {text && <div className="vc-od-search-clear" role="button" aria-label="Clear" onClick={() => setText("")} />}
                </div>
                {chips.length > 1 && (
                    <div className="vc-od-search-chips">
                        {chips.map(c => (
                            <div
                                key={c.id}
                                role="button"
                                className={"vc-od-search-chip" + (c.id === category ? " vc-od-selected" : "")}
                                onClick={() => setCategory(c.id)}
                            >
                                {c.id === "-1" ? "All" : names[c.id]} ({fmt(c.count)})
                            </div>
                        ))}
                    </div>
                )}
                {state === "error" && (
                    <div className="vc-od-search-message">Uh oh, Discovery search is having issues right now. Check back later.</div>
                )}
                {state === "ready" && guilds.length === 0 && (
                    <div className="vc-od-search-message">No communities found for "{query}". Try another search.</div>
                )}
                {state !== "error" && (
                    <div className="vc-od-search-list">
                        {guilds.map(g => {
                            const splash = splashUrl(g);
                            const icon = iconUrl(g);
                            const verified = g.features?.includes("VERIFIED");
                            const partnered = !verified && g.features?.includes("PARTNERED");
                            return (
                                <div key={g.id} className="vc-od-search-row" role="button" tabIndex={0} onClick={() => openFoundGuild(g)}>
                                    <div className="vc-od-search-splash">{splash && <img src={splash} alt="" loading="lazy" />}</div>
                                    <div className="vc-od-search-info">
                                        <div className="vc-od-search-icon">
                                            {icon ? <img src={icon} alt="" loading="lazy" /> : <span>{g.name.split(/\s+/).map(w => w[0]).join("").slice(0, 3)}</span>}
                                        </div>
                                        <div className="vc-od-search-name">
                                            {verified && <span className="vc-od-search-badge vc-od-verified" title="Verified" />}
                                            {partnered && <span className="vc-od-search-badge vc-od-partnered" title="Partnered" />}
                                            <span>{g.name}</span>
                                        </div>
                                        {g.description && <div className="vc-od-search-desc">{g.description}</div>}
                                        <div className="vc-od-search-counts">
                                            {fmt(g.approximate_presence_count)} Online <span className="vc-od-dot" /> {fmt(g.approximate_member_count)} Members
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                        {state === "loading" && <div className="vc-od-search-message">Searching...</div>}
                    </div>
                )}
            </div>
        </div>
    );
}

let searchEl: HTMLElement | null = null;
let searchRoot: ReturnType<typeof createRoot> | null = null;
let searchQuery = "";

function removeSearch() {
    searchRoot?.unmount();
    searchEl?.remove();
    searchRoot = null;
    searchEl = null;
    searchQuery = "";
}

function syncSearch() {
    const page = document.querySelector<HTMLElement>(".container_67Xl1N");
    const isSearch = page?.querySelector(".searchResultsHeader_67Xl1N");
    if (!page || !isSearch) return void (searchEl && removeSearch());

    const query = (discordSearchInput()?.value ?? "").trim()
        || (isSearch.textContent?.match(/"(.*)"/)?.[1] ?? "");

    if (searchEl && searchEl.parentElement !== page) removeSearch();
    if (!searchEl) {
        searchEl = document.createElement("div");
        searchEl.className = "vc-od-search";
        page.append(searchEl);
        searchRoot = createRoot(searchEl);
    }
    if (query !== searchQuery) {
        searchQuery = query;
        searchRoot!.render(<ErrorBoundary noop><SearchView query={query} /></ErrorBoundary>);
    }
}

// Permissions "Add: Role/Member" list: Discord no longer colors the role names, old Discord did
function colorOverwriteRoles() {
    const names = document.querySelectorAll<HTMLElement>(".createOverwritePopout_4T6RB7 .roleName_4T6RB7");
    if (!names.length) return;
    const guildId = SelectedGuildStore.getGuildId();
    if (!guildId) return;
    const roles = Object.values(GuildRoleStore.getRolesSnapshot(guildId) ?? {});
    for (const el of names) {
        const name = el.textContent ?? "";
        if (el.dataset.odName === name) continue;
        el.dataset.odName = name;
        const color = roles.find(r => r.name === name)?.colorString;
        if (color) {
            el.style.setProperty("color", color, "important");
            el.dataset.odColor = "1";
        } else {
            el.style.removeProperty("color");
            delete el.dataset.odColor;
        }
    }
}

// ---- Friends page: when you have nobody yet, Discord hides Online / All / Pending.
// Old Discord always showed them, with a Wumpus picture. We add the missing ones back;
// as soon as Discord shows its own tab (you added someone), ours goes away.
const FAKE_TABS: { name: string; img: string; w: number; h: number; text: string; button?: boolean; }[] = [
    { name: "Online", img: "a12ff54c4c5c03b41006fd96a4709c29", w: 421, h: 218, text: "No one’s around to play with Wumpus." },
    { name: "All", img: "b5eb2f7d6b3f8cc9b60be4a5dcf28015", w: 376, h: 162, text: "Wumpus is waiting on friends. You don’t have to though!", button: true },
    { name: "Pending", img: "b669713872b43ca42333264abf9c858e", w: 415, h: 200, text: "There are no pending friend requests. Here’s Wumpus for now." },
];
let activeFake: string | null = null;

function friendsBar() {
    return document.querySelector<HTMLElement>("section .tabBar_zrUwGA:has(.addFriend_zrUwGA)");
}

function renderFakeEmpty() {
    const bar = friendsBar();
    const body = document.querySelector<HTMLElement>(".tabBody_zrUwGA");
    const tab = FAKE_TABS.find(t => t.name === activeFake && bar?.querySelector(`.vc-od-ftab[data-name="${t.name}"]`));
    if (!tab) activeFake = null;

    bar?.classList.toggle("vc-od-fake-active", !!tab);
    bar?.querySelectorAll<HTMLElement>(".vc-od-ftab").forEach(el => {
        const on = el.dataset.name === activeFake;
        el.classList.toggle("selected_6zZYhF", on);
        el.setAttribute("aria-selected", String(on));
    });

    let view = document.querySelector<HTMLElement>(".vc-od-fempty");
    if (!tab || !body) {
        view?.remove();
        body?.classList.remove("vc-od-fake-active");
        return;
    }
    body.classList.add("vc-od-fake-active");
    if (view?.dataset.name === tab.name && view.parentElement === body) return;
    view?.remove();

    view = document.createElement("div");
    view.className = "vc-od-fempty";
    view.dataset.name = tab.name;
    const img = document.createElement("div");
    img.className = "vc-od-fempty-img";
    img.style.backgroundImage = `url("${OLD(tab.img)}")`;
    img.style.width = `${tab.w}px`;
    img.style.height = `${tab.h}px`;
    const text = document.createElement("div");
    text.className = "vc-od-fempty-text";
    text.textContent = tab.text;
    view.append(img, text);
    if (tab.button) {
        const btn = document.createElement("button");
        btn.className = "vc-od-fempty-button";
        btn.textContent = "Add Friend";
        btn.onclick = () => friendsBar()?.querySelector<HTMLElement>(".addFriend_zrUwGA")?.click();
        view.append(btn);
    }
    body.prepend(view);
}

function syncFriendTabs() {
    const bar = friendsBar();
    if (!bar) {
        activeFake = null;
        document.querySelector(".vc-od-fempty")?.remove();
        return;
    }
    const real = [...bar.querySelectorAll<HTMLElement>(".item_zrUwGA:not(.vc-od-ftab)")];
    const addFriend = bar.querySelector<HTMLElement>(".addFriend_zrUwGA");
    // the name without the red number (Discord's "Pending" tab reads "Pending1" when you have a request)
    const realNames = real.map(el => el.textContent?.replace(/\d+/g, "").trim().toLowerCase());
    const noFriendTabs = real.every(el => el === addFriend);

    for (const t of FAKE_TABS) {
        const need = noFriendTabs || !realNames.includes(t.name.toLowerCase());
        let el = bar.querySelector<HTMLElement>(`.vc-od-ftab[data-name="${t.name}"]`);
        if (!need) {
            el?.remove();
            continue;
        }
        if (!el) {
            el = document.createElement("div");
            el.className = "item_zrUwGA vc-od-ftab";
            el.dataset.name = t.name;
            el.setAttribute("role", "tab");
            el.tabIndex = 0;
            el.textContent = t.name;
            el.onclick = () => { activeFake = t.name; renderFakeEmpty(); };
        }
        // keep the old order: Online, All, Pending, then the rest, then Add Friend
        const after = FAKE_TABS.slice(0, FAKE_TABS.indexOf(t)).map(p => bar.querySelector(`.vc-od-ftab[data-name="${p.name}"]`)).filter(Boolean).pop();
        const want = after ? after.nextSibling : (t.name === "Online" ? bar.firstChild : addFriend);
        if (el !== want && !(el.isConnected && el.nextSibling === want)) bar.insertBefore(el, want);
    }

    // clicking one of Discord's own tabs closes ours
    if (!bar.dataset.odFtabs) {
        bar.dataset.odFtabs = "1";
        bar.addEventListener("click", e => {
            const item = (e.target as HTMLElement).closest(".item_zrUwGA");
            if (item && !item.classList.contains("vc-od-ftab") && activeFake) {
                activeFake = null;
                renderFakeEmpty();
            }
        }, true);
    }
    renderFakeEmpty();
}

function removeFriendTabs() {
    activeFake = null;
    document.querySelectorAll(".vc-od-ftab, .vc-od-fempty").forEach(el => el.remove());
    document.querySelectorAll(".vc-od-fake-active").forEach(el => el.classList.remove("vc-od-fake-active"));
}

let observer: MutationObserver | null = null;
let stepTimer: ReturnType<typeof setTimeout> | null = null;

export default definePlugin({
    name: "OldAccountCard",
    description: "Needed by the OldDiscord 2021 theme: the old Discover search page, Friends tabs and empty pictures, role colors in permissions.",
    authors: [{ name: "badr", id: 0n }],

    start() {
        enableStyle(style);
        // Checks at most every 150ms (not every frame), so clicking and busy chats stay smooth
        const run = () => {
            stepTimer = null;
            for (const step of [syncDiscover, syncSearch, colorOverwriteRoles, syncFriendTabs]) {
                try { step(); } catch (e) { console.error("[OldAccountCard]", e); }
            }
        };
        observer = new MutationObserver(() => {
            if (!stepTimer) stepTimer = setTimeout(run, 150);
        });
        observer.observe(document.body, { childList: true, subtree: true });
        run();
    },

    stop() {
        disableStyle(style);
        observer?.disconnect();
        observer = null;
        if (stepTimer) clearTimeout(stepTimer);
        stepTimer = null;
        document.querySelector(".vc-od-discover-cats")?.remove();
        removeSearch();
        removeFriendTabs();
    }
});
