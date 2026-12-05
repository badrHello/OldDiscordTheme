/*
 * OldAccountCard - a Vencord user plugin for the "OldDiscord 2021" theme.
 * Puts the old "My Account" header back on Settings > Account:
 * your picture (click it to change it), your name, your badges and the ⋯ menu
 * (Change Avatar / Delete Avatar). The picture and name above the settings menu stay where they are.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { disableStyle, enableStyle } from "@api/Styles";
import ErrorBoundary from "@components/ErrorBoundary";
import { ModalRoot } from "@utils/modal";
import { fetchUserProfile } from "@utils/discord";
import definePlugin from "@utils/types";
import { findByPropsLazy } from "@webpack";
import { Alerts, ContextMenuApi, createRoot, FluxDispatcher, GuildRoleStore, Menu, NavigationRouter, openModal, React, RestAPI, SelectedGuildStore, showToast, UserProfileStore, UserStore, useStateFromStores } from "@webpack/common";

import style from "./style.css?managed";

const HEADER_CLASS = "vc-old-account-header";
const ANCHOR = '[data-nav-anchor-key="account_info_category"]';

// Old Discord badge pictures (still on discord.com), shown in the old order
const OLD = (hash: string) => `https://discord.com/assets/${hash}.svg`;
const HOUSE: Record<string, string> = {
    hypesquad_house_1: "64ae1208b6aefc0a0c3681e6be36f0ff", // Bravery
    hypesquad_house_2: "48cf0556d93901c8cb16317be2436523", // Brilliance
    hypesquad_house_3: "9fdc63ef8a3cc1617c7586286c34e4f1", // Balance
};
const BOOST = ["fbb6f1e160280f0e9aeb5d7c452eefe1", "b4b741bef6c3de9b29e2e0653e294620", "93f5a393e22796a850931483166d7cb9",
    "4c380650960c2b1e1584115d5e9ad63b", "438dd7ecbffcf21b6cbf2773ade51a04", "7a5f78de816fcecbbd1d5d6e635cc7dd",
    "5a24b20b84fb3eafc138916729386e76", "f31d590e1f3629cd0b614330f4a8ee2a", "9ba64f1fa91ccde0eba506c1c33f3d1a"];

interface ProfileBadge { id: string; description: string; icon: string; }
interface Shown { key: string; src: string; title: string; wide?: boolean; }

function formatDate(d: any) {
    const date = d ? new Date(d) : null;
    return date && !isNaN(+date) ? date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";
}

function pickBadges(user: any, profile: any): Shown[] {
    const badges: ProfileBadge[] = profile?.badges ?? [];
    const find = (re: RegExp) => badges.find(b => re.test(b.id));
    const out: Shown[] = [];

    const house = find(/^hypesquad_house_\d$/);
    if (house) out.push({ key: house.id, src: OLD(HOUSE[house.id]), title: house.description });

    const events = find(/^hypesquad$/);
    if (events) out.push({ key: events.id, src: OLD("6c73f47daf179ffade99f501bfc5101b"), title: events.description });

    const dev = find(/^verified_developer$/);
    if (dev) out.push({ key: dev.id, src: OLD("45cd06af582dcd3c6b79370b4e3630de"), title: dev.description });

    const early = find(/^early_supporter$/);
    if (early) out.push({ key: early.id, src: OLD("23e59d799436a73c024819f84ea0b627"), title: early.description, wide: true });

    // Nitro: the old badge for anyone who has Nitro
    const nitro = find(/^premium/);
    if (nitro || user?.premiumType > 0) {
        const since = formatDate(profile?.premiumSince);
        out.push({ key: "premium", src: OLD("386884eecd36164487505ddfbac35a9d"), title: since ? `Subscriber since ${since}` : (nitro?.description ?? "Nitro Subscriber"), wide: true });
    }

    const boost = find(/^guild_booster_lvl\d+$/);
    if (boost) {
        const lvl = Math.min(Math.max(parseInt(boost.id.replace(/\D+/g, ""), 10) || 1, 1), 9);
        out.push({ key: boost.id, src: OLD(BOOST[lvl - 1]), title: boost.description });
    }
    return out;
}

function readFile(file: File) {
    return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
    });
}

async function setAvatar(avatar: string | null) {
    try {
        const { body } = await RestAPI.patch({ url: "/users/@me", body: { avatar } });
        FluxDispatcher.dispatch({ type: "CURRENT_USER_UPDATE", user: body });
        showToast({ text: avatar ? "Avatar changed" : "Avatar deleted", variant: "success" });
    } catch (e: any) {
        const msg = e?.body?.errors?.avatar?._errors?.[0]?.message ?? e?.body?.message ?? "Could not change the avatar";
        showToast({ text: msg, variant: "critical" });
    }
}

// ---- Old "EDIT MEDIA" window: move and zoom the picture inside the circle, then Apply ----
const AREA_W = 550, AREA_H = 400, CIRCLE = 400, OUT = 512;
const Root = ModalRoot as any;
const ImageIcon = ({ size }: { size: number; }) => (
    <svg className="vc-old-crop-icon" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <path fill="currentColor" d="M56 50.6667V13.3333C56 10.4 53.6 8 50.6667 8H13.3333C10.4 8 8 10.4 8 13.3333V50.6667C8 53.6 10.4 56 13.3333 56H50.6667C53.6 56 56 53.6 56 50.6667ZM22.6667 36L29.3333 44.0267L38.6667 32L50.6667 48H13.3333L22.6667 36Z" />
    </svg>
);

function CropModal({ src, modalProps }: { src: string; modalProps: any; }) {
    const [img, setImg] = React.useState<HTMLImageElement | null>(null);
    const [zoom, setZoom] = React.useState(1);
    const [pos, setPos] = React.useState({ x: 0, y: 0 });
    const drag = React.useRef<{ x: number; y: number; px: number; py: number; } | null>(null);

    React.useEffect(() => {
        const i = new Image();
        i.onload = () => setImg(i);
        i.src = src;
    }, [src]);

    const base = img ? CIRCLE / Math.min(img.naturalWidth, img.naturalHeight) : 1;
    const scale = base * zoom;
    const w = img ? img.naturalWidth * scale : 0;
    const h = img ? img.naturalHeight * scale : 0;

    // keep the circle always covered by the picture
    const clamp = (p: { x: number; y: number; }) => {
        const mx = Math.max(0, (w - CIRCLE) / 2), my = Math.max(0, (h - CIRCLE) / 2);
        return { x: Math.min(mx, Math.max(-mx, p.x)), y: Math.min(my, Math.max(-my, p.y)) };
    };
    const shown = clamp(pos);
    const left = (AREA_W - w) / 2 + shown.x;
    const top = (AREA_H - h) / 2 + shown.y;

    function apply() {
        if (!img) return;
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = OUT;
        const cx = (AREA_W - CIRCLE) / 2, cy = (AREA_H - CIRCLE) / 2;
        canvas.getContext("2d")!.drawImage(img, (cx - left) / scale, (cy - top) / scale, CIRCLE / scale, CIRCLE / scale, 0, 0, OUT, OUT);
        modalProps.onClose();
        setAvatar(canvas.toDataURL("image/png"));
    }

    return (
        <Root {...modalProps} className="vc-old-crop-root">
            <div className="vc-old-crop-header">Edit Media</div>
            <div
                className="vc-old-crop-area"
                onPointerDown={e => {
                    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                    drag.current = { x: e.clientX, y: e.clientY, px: shown.x, py: shown.y };
                }}
                onPointerMove={e => {
                    const d = drag.current;
                    if (d) setPos({ x: d.px + e.clientX - d.x, y: d.py + e.clientY - d.y });
                }}
                onPointerUp={() => { drag.current = null; }}
            >
                {img && <img src={src} alt="" draggable={false} style={{ width: w, height: h, left, top }} />}
                <div className="vc-old-crop-circle" />
            </div>
            <div className="vc-old-crop-zoom">
                <ImageIcon size={24} />
                <input
                    type="range"
                    min={1}
                    max={3}
                    step={0.01}
                    value={zoom}
                    onChange={e => setZoom(Number(e.currentTarget.value))}
                />
                <ImageIcon size={48} />
            </div>
            <div className="vc-old-crop-footer">
                <button className="vc-old-crop-cancel" onClick={modalProps.onClose}>Cancel</button>
                <button className="vc-old-crop-apply" onClick={apply} disabled={!img}>Apply</button>
            </div>
        </Root>
    );
}

function pickAndUpload() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".jpg,.jpeg,.png,.gif,.webp";
    input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return;
        const data = await readFile(file);
        // GIFs keep their animation, so they are uploaded as they are; other pictures open the crop window first
        if (file.type === "image/gif") return void setAvatar(data);
        openModal(props => <CropModal src={data} modalProps={props} />);
    };
    input.click();
}

function confirmDelete() {
    Alerts.show({
        title: "Delete Avatar",
        body: "Are you sure you want to delete your avatar?",
        confirmText: "Delete",
        cancelText: "Cancel",
        onConfirm: () => setAvatar(null)
    });
}

function openMenu(e: React.MouseEvent) {
    ContextMenuApi.openContextMenu(e, () => (
        <Menu.Menu navId="vc-old-account-menu" onClose={ContextMenuApi.closeContextMenu} aria-label="More Options">
            <Menu.MenuItem id="vc-old-account-change" label="Change Avatar" action={pickAndUpload} />
            <Menu.MenuItem id="vc-old-account-delete" label="Delete Avatar" color="danger" action={confirmDelete} />
        </Menu.Menu>
    ));
}

function Header() {
    const user = useStateFromStores([UserStore], () => UserStore.getCurrentUser());
    const profile = useStateFromStores([UserProfileStore], () => user && UserProfileStore.getUserProfile(user.id));

    React.useEffect(() => {
        if (user && !profile) fetchUserProfile(user.id).catch(() => { });
    }, [user?.id, profile]);

    if (!user) return null;

    const badges = pickBadges(user, profile);
    const avatarUrl = user.getAvatarURL(undefined, 160, true);

    return (
        <>
            <div className="vc-old-account-avatar" role="button" aria-label="Change Avatar" onClick={pickAndUpload}>
                <img src={avatarUrl} alt="" />
                <div className="vc-old-account-avatar-hint">Change<br />Avatar</div>
                <div className="vc-old-account-avatar-icon" />
            </div>
            <div className="vc-old-account-details">
                <div className="vc-old-account-name">{user.username}</div>
                {badges.length > 0 && (
                    <div className="vc-old-account-badges">
                        {badges.map(b => (
                            <span key={b.key} className="vc-old-account-badge" data-tip={b.title}>
                                <img className={b.wide ? "vc-old-account-badge-wide" : undefined} src={b.src} alt={b.title} />
                            </span>
                        ))}
                    </div>
                )}
            </div>
            {user.avatar
                ? <div className="vc-old-account-more" role="button" aria-label="More Options" onClick={openMenu} />
                : <button className="vc-old-account-upload" onClick={pickAndUpload}>Upload Avatar</button>}
        </>
    );
}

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

const roots = new Map<HTMLElement, ReturnType<typeof createRoot>>();
let observer: MutationObserver | null = null;

function mount() {
    const section = document.querySelector<HTMLElement>(ANCHOR);
    const card = section?.lastElementChild as HTMLElement | null;
    if (!card || card.querySelector(`:scope > .${HEADER_CLASS}`)) return;

    const el = document.createElement("div");
    el.className = HEADER_CLASS;
    card.prepend(el);
    const root = createRoot(el);
    root.render(<ErrorBoundary noop><Header /></ErrorBoundary>);
    roots.set(el, root);
}

function cleanup() {
    for (const [el, root] of roots) {
        if (!el.isConnected) {
            root.unmount();
            roots.delete(el);
        }
    }
}

export default definePlugin({
    name: "OldAccountCard",
    description: "Needed by the OldDiscord 2021 theme: old My Account header (picture, name, badges, Change / Delete Avatar) and the old Discover search page (categories, list of servers).",
    authors: [{ name: "badr", id: 0n }],

    start() {
        enableStyle(style);
        // Checks at most once per frame, so busy chats stay smooth
        let queued = false;
        observer = new MutationObserver(() => {
            if (queued) return;
            queued = true;
            requestAnimationFrame(() => {
                queued = false;
                // each part on its own, so a problem in one never breaks Discord or the others
                for (const step of [cleanup, () => document.querySelector(ANCHOR) && mount(), syncDiscover, syncSearch, colorOverwriteRoles, syncFriendTabs]) {
                    try { step(); } catch (e) { console.error("[OldAccountCard]", e); }
                }
            });
        });
        observer.observe(document.body, { childList: true, subtree: true });
        mount();
    },

    stop() {
        disableStyle(style);
        observer?.disconnect();
        observer = null;
        document.querySelector(".vc-od-discover-cats")?.remove();
        removeSearch();
        removeFriendTabs();
        for (const [el, root] of roots) {
            root.unmount();
            el.remove();
        }
        roots.clear();
    }
});
