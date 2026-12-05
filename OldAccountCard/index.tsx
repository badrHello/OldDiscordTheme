/*
 * OldAccountCard - a Vencord user plugin for the "OldDiscord 2021" theme.
 * Puts the old "My Account" header back on Settings > Account:
 * your picture (click it to change it), your name, your badges and the ⋯ menu
 * (Change Avatar / Delete Avatar). The picture and name above the settings menu stay where they are.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { disableStyle, enableStyle } from "@api/Styles";
import { fetchUserProfile } from "@utils/discord";
import definePlugin from "@utils/types";
import { Alerts, ContextMenuApi, createRoot, FluxDispatcher, Menu, React, RestAPI, showToast, UserProfileStore, UserStore, useStateFromStores } from "@webpack/common";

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

function pickAndUpload() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".jpg,.jpeg,.png,.gif,.webp";
    input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return;
        setAvatar(await readFile(file));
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
    root.render(<Header />);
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
    description: "Old Discord 'My Account' header on Settings > Account: picture, name, badges and the Change / Delete Avatar menu.",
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
                cleanup();
                if (document.querySelector(ANCHOR)) mount();
            });
        });
        observer.observe(document.body, { childList: true, subtree: true });
        mount();
    },

    stop() {
        disableStyle(style);
        observer?.disconnect();
        observer = null;
        for (const [el, root] of roots) {
            root.unmount();
            el.remove();
        }
        roots.clear();
    }
});
