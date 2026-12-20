/*
 * OldProfileCard - a Vencord user plugin, the profile part of OldDiscordTheme.
 * Settings > Profiles in the old style (form + preview card), avatar upload with the old crop window,
 * the custom status as a line under the name, the "User Info" tab on the big profile, and a marker
 * for cards with a banner picture. Use it with OldProfileCard.theme.css.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { disableStyle, enableStyle } from "@api/Styles";
import ErrorBoundary from "@components/ErrorBoundary";
import { ModalRoot } from "@utils/modal";
import { fetchUserProfile } from "@utils/discord";
import definePlugin from "@utils/types";
import { filters, find, findByCodeLazy, findByPropsLazy, findComponentByCodeLazy, findStoreLazy, waitFor } from "@webpack";
import { Alerts, ChannelActionCreators, createRoot, DisplayProfileUtils, Menu, Tooltip, NavigationRouter, PresenceStore, FluxDispatcher, GuildMemberStore, GuildStore, openModal, React, RestAPI, SelectedGuildStore, showToast, UserProfileStore, UserStore, useStateFromStores } from "@webpack/common";

import { PENCIL } from "./pencil";
import { SHOP_ART, SHOP_BG } from "./shopArt";
import style from "./style.css?managed";

// Old Discord picture (still on discord.com)
const OLD = (hash: string) => `https://discord.com/assets/${hash}.svg`;
interface ProfileBadge { id: string; description: string; icon: string; }
interface Shown { key: string; src: string; title: string; wide?: boolean; }

function formatDate(d: any) {
    const date = d ? new Date(d) : null;
    return date && !isNaN(+date) ? date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";
}

// The badges you really have, with Discord's own pictures (Nitro Diamond, Server Boosting...), in Discord's order
function pickBadges(user: any, profile: any): Shown[] {
    const badges: ProfileBadge[] = profile?.badges ?? [];
    if (badges.length) {
        return badges.map(b => ({
            key: b.id,
            src: `https://cdn.discordapp.com/badge-icons/${b.icon}.png`,
            title: b.description
        }));
    }
    // profile not loaded yet: at least the old Nitro badge for Nitro users
    if (user?.premiumType > 0) {
        const since = formatDate(profile?.premiumSince);
        return [{ key: "premium", src: OLD("386884eecd36164487505ddfbac35a9d"), title: since ? `Subscriber since ${since}` : "Nitro Subscriber", wide: true }];
    }
    return [];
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

function CropModal({ src, gif, modalProps }: { src: string; gif?: boolean; modalProps: any; }) {
    const [img, setImg] = React.useState<HTMLImageElement | null>(null);
    const [zoom, setZoom] = React.useState(1);
    const [pos, setPos] = React.useState({ x: 0, y: 0 });
    const drag = React.useRef<{ x: number; y: number; px: number; py: number; } | null>(null);

    React.useEffect(() => {
        const i = new Image();
        i.onload = () => setImg(i);
        // a broken file: say so and close, instead of an empty window with Apply greyed out
        i.onerror = () => { showToast({ text: "Could not open that picture", variant: "critical" }); modalProps.onClose(); };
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
        // an animated GIF that was not moved or zoomed is uploaded as it is, so it keeps moving
        if (gif && zoom === 1 && shown.x === 0 && shown.y === 0) {
            modalProps.onClose();
            return void setAvatar(src);
        }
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
        if (!file.type.startsWith("image/")) return void showToast({ text: "Please choose a picture (PNG, JPG, GIF or WebP)", variant: "critical" });
        if (file.size > 10 * 1024 * 1024) return void showToast({ text: "Avatars can be 10MB at most", variant: "critical" });
        let data: string;
        try { data = await readFile(file); } catch { return void showToast({ text: "Could not read that picture", variant: "critical" }); }
        // every picture opens the old "Edit Media" window first, so you can move and zoom it
        openModal(props => <CropModal src={data} gif={file.type === "image/gif"} modalProps={props} />);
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

// ---- Settings > Profiles: the old page, right under My Account.
// "Main Profile" / "Per-server Profiles" tabs, the form on the left and the old user card on the right.
// Things the old page never had (decorations, nameplates, effects, widgets) open Discord's own editor.
const PROFILES_ITEM = "vc-od-profiles-item";
let profilesOpen = false;
let profilesRoot: { el: HTMLElement; root: ReturnType<typeof createRoot>; } | null = null;

// How bright a color looks (0 dark .. 1 light), the way Discord picked light or dark profile cards:
// gray #999 already counts as light, red #ed4245 as dark
function brightness(hex: string) {
    const n = parseInt(hex.replace("#", ""), 16);
    if (isNaN(n)) return 0;
    return (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255;
}
function lum(r: number, g: number, b: number) {
    const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function rgbToLab(r: number, g: number, b: number) {
    const f = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const [R, G, B] = [f(r), f(g), f(b)];
    const x = (0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.950470;
    const y = (0.2126729 * R + 0.7151522 * G + 0.0721750 * B);
    const z = (0.0193339 * R + 0.1191920 * G + 0.9503041 * B) / 1.088830;
    const t = (v: number) => v > 0.008856452 ? Math.cbrt(v) : v / 0.12841855 + 0.137931034;
    const [fx, fy, fz] = [t(x), t(y), t(z)];
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
function labToRgb(L: number, A: number, B: number) {
    const fy = (L + 16) / 116, fx = fy + A / 500, fz = fy - B / 200;
    const t = (v: number) => v > 0.206896552 ? v ** 3 : 0.12841855 * (v - 0.137931034);
    const [x, y, z] = [0.950470 * t(fx), t(fy), 1.088830 * t(fz)];
    const g = (v: number) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.00304 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)));
    return [g(3.2404542 * x - 1.5371385 * y - 0.4985314 * z), g(-0.9692660 * x + 1.8760108 * y + 0.0415560 * z), g(0.0556434 * x - 0.2040259 * y + 1.0572252 * z)];
}
// the "Example Button" colour of the old preview
function buttonColor(hex: string) {
    const n = parseInt(hex.replace("#", ""), 16) || 0;
    let c = [n >> 16 & 255, n >> 8 & 255, n & 255];
    const contrast = (v: number[]) => 1.05 / (lum(v[0], v[1], v[2]) + 0.05);
    for (let i = 0; i < 100; i++) {
        const k = contrast(c);
        if (k >= 7 && k <= 10) break;
        const lab = rgbToLab(c[0], c[1], c[2]);
        lab[0] += k < 7 ? -18 : 18;
        c = labToRgb(lab[0], lab[1], lab[2]);
    }
    return `rgb(${c.join(", ")})`;
}
// Nitro users who never picked profile colours: old Discord used the two main colours of their picture
// (white and see-through pixels left out), so their card still had the coloured Nitro look
const paletteCache = new Map<string, string[]>();
function useAvatarPalette(url: string | undefined) {
    const [pal, setPal] = React.useState<string[] | null>(() => (url && paletteCache.get(url)) || null);
    React.useEffect(() => {
        if (!url) return;
        const cached = paletteCache.get(url);
        if (cached) return void setPal(cached);
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => {
            try {
                const c = document.createElement("canvas");
                c.width = c.height = 64;
                const ctx = c.getContext("2d")!;
                ctx.drawImage(img, 0, 0, 64, 64);
                const d = ctx.getImageData(0, 0, 64, 64).data;
                const px: number[][] = [];
                for (let i = 0; i < d.length; i += 4 * 3) {
                    if (d[i + 3] < 125 || (d[i] > 250 && d[i + 1] > 250 && d[i + 2] > 250)) continue;
                    px.push([d[i], d[i + 1], d[i + 2]]);
                }
                if (!px.length) return;
                // two groups of similar colours; the bigger group is the primary colour
                let k = [px[0], px[Math.floor(px.length / 2)]];
                let groups: number[][][] = [[], []];
                for (let it = 0; it < 8; it++) {
                    groups = [[], []];
                    for (const p of px) {
                        const dist = k.map(c => (c[0] - p[0]) ** 2 + (c[1] - p[1]) ** 2 + (c[2] - p[2]) ** 2);
                        groups[dist[0] <= dist[1] ? 0 : 1].push(p);
                    }
                    k = groups.map((g, i) => g.length ? [0, 1, 2].map(j => Math.round(g.reduce((s, p) => s + p[j], 0) / g.length)) : k[i]);
                }
                const order = groups[0].length >= groups[1].length ? [0, 1] : [1, 0];
                const hex = (c: number[]) => "#" + c.map(v => v.toString(16).padStart(2, "0")).join("");
                const res = order.map(i => hex(k[i]));
                paletteCache.set(url, res);
                setPal(res);
            } catch { }
        };
        img.src = url;
    }, [url]);
    return pal;
}
const hexColor = (n: number | null | undefined) => n == null ? "" : "#" + n.toString(16).padStart(6, "0");
const hexNum = (hex: string) => parseInt(hex.replace("#", ""), 16) || 0;
const isHex = (s: string) => /^#[0-9a-f]{6}$/i.test(s);

// ---- the old colour swatch and colour picker (copied from old Discord, our own code so it can't crash) ----
function hexToHsv(hex: string) {
    const n = hexNum(hex);
    const r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
    let h = 0;
    if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { h: (h * 60 + 360) % 360, s: max ? d / max : 0, v: max };
}
function hsvToHex(h: number, s: number, v: number) {
    const f = (n: number) => { const k = (n + h / 60) % 6; return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))); };
    return "#" + [f(5), f(3), f(1)].map(x => x.toString(16).padStart(2, "0")).join("");
}
// the three extra suggested colours old Discord made from the picture's main colour (hues spread around the wheel)
function complementary(hex: string) {
    const n = hexNum(hex);
    let r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    let h = Math.round(60 * (d === 0 ? 0 : max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4));
    if (h < 0) h += 360;
    let l = (max + min) / 2;
    let s = +(100 * (d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1)))).toFixed(1);
    l = +(100 * l).toFixed(1);
    if (s < 30) s += 30;
    if (l > 80) l -= 40;
    if (l < 20) l += 15;
    const out: string[] = [];
    for (let i = 0; i < 3; i++) {
        h -= 90;
        if (h < 0) h += 360;
        const a = s * Math.min(l / 100, 1 - l / 100) / 100;
        const c = (k: number) => { const x = (k + h / 30) % 12; return Math.round(255 * (l / 100 - a * Math.max(Math.min(x - 3, 9 - x, 1), -1))).toString(16).padStart(2, "0"); };
        out.push("#" + c(0) + c(8) + c(4));
    }
    return out;
}

function useDrag(onMove: (x: number, y: number) => void) {
    return (e: React.MouseEvent<HTMLDivElement>) => {
        const box = e.currentTarget.getBoundingClientRect();
        const move = (ev: MouseEvent) => onMove(
            Math.min(1, Math.max(0, (ev.clientX - box.left) / box.width)),
            Math.min(1, Math.max(0, (ev.clientY - box.top) / box.height))
        );
        move(e.nativeEvent);
        const up = () => { window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); };
        window.addEventListener("mousemove", move);
        window.addEventListener("mouseup", up);
        e.preventDefault();
    };
}

function ColorPopout({ color, onChange, suggested }: { color: string; onChange(hex: string): void; suggested?: string[]; }) {
    const [hsv, setHsv] = React.useState(() => hexToHsv(color));
    const [input, setInput] = React.useState(color);
    // a new colour from outside (a suggested colour, the eye dropper, Reset): follow it
    React.useEffect(() => {
        if (hsvToHex(hsv.h, hsv.s, hsv.v) !== color.toLowerCase()) setHsv(hexToHsv(color));
        setInput(color);
    }, [color]);
    const apply = (h: number, s: number, v: number) => {
        setHsv({ h, s, v });
        const hex = hsvToHex(h, s, v);
        setInput(hex);
        onChange(hex);
    };
    const onSat = useDrag((x, y) => apply(hsv.h, x, 1 - y));
    const onHue = useDrag(x => apply(Math.min(359.9, x * 360), hsv.s, hsv.v));
    const typed = (v: string) => {
        const t = v[0] === "#" ? v : "#" + v;
        setInput(t);
        if (isHex(t)) { setHsv(hexToHsv(t)); onChange(t.toLowerCase()); }
    };
    const pickFromPage = async () => {
        try {
            const { sRGBHex } = await new (window as any).EyeDropper().open();
            typed(sRGBHex);
        } catch { }
    };
    return (
        <div className="vc-od-cp" role="dialog" aria-label="Pick a Color" onMouseDown={e => e.stopPropagation()}>
            <div>
                <div className="vc-od-cp-sat" style={{ background: hsvToHex(hsv.h, 1, 1) }} onMouseDown={onSat}>
                    <div className="vc-od-cp-sat-white" />
                    <div className="vc-od-cp-sat-black" />
                    <div className="vc-od-cp-sat-dot" style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }} />
                </div>
                <div className="vc-od-cp-hue" onMouseDown={onHue}>
                    <div className="vc-od-cp-hue-knob" style={{ left: `${hsv.h / 360 * 100}%` }} />
                </div>
            </div>
            <div className="vc-od-cp-row">
                {"EyeDropper" in window && (
                    <div className="vc-od-cp-dropper" role="button" aria-label="Pick a color from the page" onClick={pickFromPage}>
                        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M14.994 1.006C13.858-.257 11.904-.3 10.72.89L8.637 2.975l-.696-.697-1.387 1.388 5.557 5.557 1.387-1.388-.697-.697 1.964-1.964c1.13-1.13 1.3-2.985.23-4.168zm-13.25 10.25c-.225.224-.408.48-.55.764L.02 14.37l1.39 1.39 2.35-1.174c.283-.14.54-.33.765-.55l4.808-4.808-2.776-2.776-4.813 4.803z" /></svg>
                    </div>
                )}
                <input className="vc-od-cp-input" value={input} maxLength={7} spellCheck={false} onChange={e => typed(e.currentTarget.value)} />
            </div>
            {!!suggested?.length && (
                <div className="vc-od-cp-suggested">
                    {suggested.map((c, i) => <div key={c + i} className="vc-od-cp-suggestion" role="button" aria-label={c} style={{ backgroundColor: c }} onClick={() => typed(c)} />)}
                </div>
            )}
        </div>
    );
}

// the 69x50 swatch with the pencil; a click opens the picker to its right
function ColorSwatch({ color, onChange, label, suggested }: { color: string; onChange(hex: string): void; label?: string; suggested?: string[]; }) {
    const [open, setOpen] = React.useState(false);
    const ref = React.useRef<HTMLDivElement>(null);
    React.useEffect(() => {
        if (!open) return;
        const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
        const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } };
        document.addEventListener("mousedown", down);
        document.addEventListener("keydown", key, true);
        return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key, true); };
    }, [open]);
    const dark = brightness(color) < 0.5;
    return (
        <div className="vc-od-swatch-wrap" ref={ref}>
            <div className="vc-od-swatch" role="button" tabIndex={0} aria-label="Select custom color" aria-expanded={open}
                style={{ backgroundColor: color, borderColor: color.toLowerCase() === "#313338" ? "#4e5058" : color }}
                onClick={() => setOpen(o => !o)} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") setOpen(o => !o); }}>
                <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path fillRule="evenodd" clipRule="evenodd" fill={dark ? "#fff" : "#4e5058"} d="M19.2929 9.8299L19.9409 9.18278C21.353 7.77064 21.353 5.47197 19.9409 4.05892C18.5287 2.64678 16.2292 2.64678 14.817 4.05892L14.1699 4.70694L19.2929 9.8299ZM12.8962 5.97688L5.18469 13.6906L10.3085 18.813L18.0201 11.0992L12.8962 5.97688ZM4.11851 20.9704L8.75906 19.8112L4.18692 15.239L3.02678 19.8796C2.95028 20.1856 3.04028 20.5105 3.26349 20.7337C3.48669 20.9569 3.8116 21.046 4.11851 20.9704Z" /></svg>
            </div>
            {label && <div className="vc-od-swatch-label">{label}</div>}
            {open && <ColorPopout color={color} onChange={onChange} suggested={suggested} />}
        </div>
    );
}

// Opens Discord's own profile editor and then the picker inside it (decorations, effects, styles...)
// The editor stays hidden: only the picker window shows. When the picker closes,
// the change is saved (the editor's own Save button) and the hidden editor is closed.
let pickerState: { seen: boolean; started: number; closing: boolean; lastOpen: number; } | null = null;
let pickerRecheck: ReturnType<typeof setTimeout> | null = null;

function editorRoot() {
    return document.querySelector(".layoutContainer_s3DB6Y > .editingPanel_s3DB6Y")?.closest<HTMLElement>(".root_ZhNJfE") ?? null;
}

function finishPicker() {
    const close = () => editorRoot()?.querySelector<HTMLElement>('.modalHeaderButtons_ZhNJfE button, button[aria-label="Close"]')?.click();
    close();
    pickerState = null;
    // the editor stays hidden until it has finished closing, so your profile does not flash up;
    // while it is still busy saving it refuses to close, so it is asked again every half second (up to 10s)
    let tries = 0;
    const done = () => {
        if (pickerState) return;
        if (editorRoot() && ++tries < 100) {
            if (tries % 5 === 0) close();
            return void setTimeout(done, 100);
        }
        document.documentElement.removeAttribute("data-vc-od-picker");
        document.documentElement.removeAttribute("data-vc-od-saving");
    };
    setTimeout(done, 100);
}

function syncPickerMode() {
    if (!pickerState || pickerState.closing) return;
    const root = editorRoot();
    const pickerOpen = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].some(d =>
        !d.querySelector(".editingPanel_s3DB6Y, .sidebar_cR4ic2") && !(root && root.contains(d)) && !d.closest(".root_ZhNJfE")?.querySelector(".editingPanel_s3DB6Y"));
    if (pickerOpen) { pickerState.seen = true; pickerState.lastOpen = Date.now(); return; }
    if (!pickerState.seen) {
        if (Date.now() - pickerState.started > 6000) finishPicker();
        return;
    }
    // one picker window can open the next (Select an Image -> crop window): only finish when none has been
    // open for a moment, so the editor never shows in between
    if (Date.now() - pickerState.lastOpen < 1200) {
        if (!pickerRecheck) pickerRecheck = setTimeout(() => { pickerRecheck = null; syncPickerMode(); }, 300);
        return;
    }
    pickerState.closing = true;
    document.documentElement.setAttribute("data-vc-od-saving", "");
    // the change is saved right away (Discord's own Save, in the hidden editor), then the editor closes
    if (!hasDiscordChanges()) { finishPicker(); return; }
    clickEditorButton("Save").then(clicked => (clicked ? waitSaved() : Promise.resolve("failed"))).then(async result => {
        // not saved: throw the change away in the editor first, otherwise it refuses to close
        if (result !== "saved") await clickEditorButton("Reset", 1500);
        finishPicker();
    });
}

// Discord sometimes asks "Wait! Are you human?" when a profile is saved: while that check is open we keep waiting
// (it is yours to answer), and only then close the hidden editor
// (only a real, visible "Are you human?" window counts: hCaptcha keeps a hidden frame on the page all the time,
// which made saving wait for minutes behind a dark screen)
const humanCheckOpen = () => [...document.querySelectorAll<HTMLElement>('[role="dialog"]')]
    .some(d => /are you human/i.test(d.textContent ?? "") && d.getBoundingClientRect().height > 0);
// "saved", or "cancelled" when you close the "Are you human?" window without answering (then you get control back
// at once), or "failed"
function waitSaved() {
    return new Promise<"saved" | "cancelled" | "failed">(resolve => {
        const start = Date.now();
        let quietSince = Date.now();
        let checkSeen = false;
        let closedAt = 0;
        const t = setInterval(() => {
            const open = humanCheckOpen();
            if (open) { checkSeen = true; closedAt = 0; quietSince = Date.now(); }
            else if (checkSeen && !closedAt) closedAt = Date.now();
            const saved = !hasDiscordChanges();
            // after you answer the check, Discord sends the save again: give it a few seconds before calling it
            // cancelled (closing the check with X leaves the change unsaved, so it ends up "cancelled" then)
            const cancelled = checkSeen && !open && closedAt && Date.now() - closedAt > 5000;
            const result = saved ? "saved" : cancelled ? "cancelled" : Date.now() - quietSince > 15000 || Date.now() - start > 180000 ? "failed" : null;
            if (!result) return;
            clearInterval(t);
            resolve(result);
        }, 200);
    });
}

// a button of Discord's "Don't forget to save your changes!" bar (not ours: ours says "Save Changes")
function findEditorButton(text: string) {
    return [...document.querySelectorAll<HTMLButtonElement>("button")].find(b => {
        if (b.textContent?.trim() !== text || b.closest(".vc-od-profiles")) return false;
        for (let el: HTMLElement | null = b.parentElement, i = 0; el && i < 6; el = el.parentElement, i++)
            if (/save your changes/i.test(el.textContent ?? "")) return true;
        return false;
    });
}
function clickEditorButton(text: string, wait = 4000) {
    return new Promise<boolean>(resolve => {
        const start = Date.now();
        const t = setInterval(() => {
            const b = findEditorButton(text);
            if (b) { clearInterval(t); b.click(); resolve(true); }
            else if (Date.now() - start > wait) { clearInterval(t); resolve(false); }
        }, 100);
    });
}

// ---- Discord's unsaved profile changes (decoration, nameplate, effect, name style) ----
// Discord's pickers put what you choose here first; Discord saves it all when you press Save.
let PendingStore: any = null;
waitFor(filters.byProps("getPendingChanges", "getTryItOutChanges"), m => PendingStore = m);
const hasDiscordChanges = () => { try { return !!PendingStore?.hasUnsavedChanges?.(); } catch { return false; } };

function usePending() {
    const [, update] = React.useReducer((n: number) => n + 1, 0);
    React.useEffect(() => {
        let store: any = null;
        const hook = () => {
            if (store || !PendingStore) return !!store;
            store = PendingStore;
            store.addChangeListener(update);
            update();
            return true;
        };
        const t = hook() ? null : setInterval(() => { if (hook()) clearInterval(t!); }, 500);
        return () => { if (t) clearInterval(t); store?.removeChangeListener(update); };
    }, []);
    let pending: any = {};
    try { pending = PendingStore?.getPendingChanges?.() ?? {}; } catch { }
    return { pending, unsaved: hasDiscordChanges() };
}

// Discord saves (or throws away) its unsaved changes from its own editor: open it hidden, press its button, close it
function runEditorButton(text: "Save" | "Reset") {
    return new Promise<boolean>(resolve => {
        document.documentElement.setAttribute("data-vc-od-picker", "");
        document.documentElement.setAttribute("data-vc-od-saving", "");
        pickerState = null;
        openDiscordEditor();
        clickEditorButton(text, 8000).then(async clicked => {
            if (!clicked) { finishPicker(); return resolve(false); }
            const result = await waitSaved();
            // not saved (human check closed, or an error): throw the change away in the hidden editor, otherwise
            // it refuses to close; your choice is gone, so you can pick again
            if (result !== "saved") await clickEditorButton("Reset", 1500);
            setTimeout(finishPicker, 300);
            resolve(result === "saved");
        });
    });
}

// Discord's pickers, opened straight from our page (no editor in between).
// If Discord ever changes them so they can't be found, the old way (through the hidden editor) is used.
const OPENERS: Record<string, string[]> = {
    "Change Avatar Decoration": ["initialSelectedDecoration:", "stackingBehavior:"],
    "Change Nameplate": ["initialSelectedNameplate:", "stackingBehavior:"],
    "Change Profile Effect": ["initialSelectedEffect:", "stackingBehavior:"],
    "Change Profile Frame": ["initialSelectedProfileFrame:", "stackingBehavior:"],
    "Change Display Name Style": ["tryOnDisplayNameStyles:", "stackingBehavior:"]
};
function openPicker(label: string) {
    const code = OPENERS[label];
    const open = code && find(filters.byCode(...code), { isIndirect: true });
    if (typeof open === "function") {
        try { open({ analyticsLocations: [], stackingBehavior: "stack" }); return; } catch (e) { console.error("[OldProfileCard]", e); }
    }
    openDiscordPicker(label);
}

// Discord renames its editor buttons now and then, so a button is found by its label first,
// then by a word in its label, then by the title of its section in the editor
const PICKERS: Record<string, { words: string[]; section?: string; index?: number; }> = {
    "Change Display Name Style": { words: ["display name style"], section: "Display Name Style" },
    "Change Avatar Decoration": { words: ["decoration"], section: "Avatar & Decoration", index: 1 },
    "Change Nameplate": { words: ["nameplate"], section: "Nameplate" },
    "Change Profile Effect": { words: ["profile effect", "effect"], section: "Profile Effect & Frame" },
    "Change Profile Frame": { words: ["profile frame", "frame"], section: "Profile Effect & Frame", index: 1 },
    "Change Banner Image": { words: ["banner"], section: "Banner" }
};
function findPickerButton(label: string) {
    const exact = document.querySelector<HTMLElement>(`[aria-label="${label}"]`);
    if (exact) return exact;
    const info = PICKERS[label];
    if (!info) return null;
    const scope = document.querySelector(".editingPanel_s3DB6Y") ?? document;
    const buttons = [...scope.querySelectorAll<HTMLElement>('button[aria-label], [role="button"][aria-label]')];
    for (const w of info.words) {
        const b = buttons.find(el => el.getAttribute("aria-label")!.toLowerCase().includes(w));
        if (b) return b;
    }
    if (!info.section) return null;
    const head = [...scope.querySelectorAll<HTMLElement>("h1, h2, h3, h4, label, div, span")]
        .find(el => el.childElementCount === 0 && el.textContent?.trim().toLowerCase() === info.section!.toLowerCase());
    for (let box = head?.parentElement, i = 0; box && i < 4; box = box.parentElement, i++) {
        const inside = [...box.querySelectorAll<HTMLElement>('button, [role="button"]')];
        if (inside.length > (info.index ?? 0)) return inside[info.index ?? 0];
    }
    return null;
}

function openDiscordPicker(label: string) {
    document.documentElement.setAttribute("data-vc-od-picker", "");
    pickerState = { seen: false, started: Date.now(), closing: false, lastOpen: 0 };
    openDiscordEditor();
    let tries = 0;
    const t = setInterval(() => {
        const btn = findPickerButton(label);
        if (btn) { clearInterval(t); btn.click(); }
        else if (++tries > 40) clearInterval(t);
    }, 100);
}

// Discord's big profile editor only opens when our page asks for one of its pickers
let allowEditor = false;
const ProfileModalActions = findByPropsLazy("openUserProfileModal");
function openDiscordEditor() {
    allowEditor = true;
    // new Discord: your own full profile is the profile editor (with the Change Decoration / Nameplate... buttons)
    try {
        ProfileModalActions.openUserProfileModal({ userId: UserStore.getCurrentUser().id });
    } catch {
        document.querySelector<HTMLElement>(".profileCustomizationTab_iVwosX")?.closest<HTMLElement>(".item_xyJHva")?.click();
    }
    setTimeout(() => { allowEditor = false; }, 500);
}

// "Edit Profile" (your card) and "Edit Profiles" (top of Settings) open Settings > Profiles instead
function openProfilesSettings() {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", keyCode: 27, bubbles: true }));
    const openPage = () => {
        const item = document.querySelector<HTMLElement>(`.${PROFILES_ITEM}`);
        if (!item) return false;
        item.click();
        return true;
    };
    if (openPage()) return;
    document.querySelector<HTMLElement>('[aria-label="User Settings"]')?.click();
    let tries = 0;
    const t = setInterval(() => { if (openPage() || ++tries > 40) clearInterval(t); }, 100);
}

function onEditProfileClick(e: MouseEvent) {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (target.closest(".profileCustomizationTab_iVwosX")) {
        if (allowEditor) return;
        e.preventDefault();
        e.stopPropagation();
        profilesOpen = true;
        renderProfiles();
        return;
    }
    if (target.closest(".editButton_Pi_vdk") && !document.documentElement.hasAttribute("data-vc-od-picker")) {
        e.preventDefault();
        e.stopPropagation();
        openProfilesSettings();
        return;
    }
    const btn = target.closest<HTMLElement>('button, [role="button"], [class*="menuItem_"]');
    if (btn && btn.closest(".user-profile-popout") && btn.textContent?.trim() === "Edit Profile") {
        e.preventDefault();
        e.stopPropagation();
        openProfilesSettings();
    }
}

async function refreshProfile(id: string) {
    try {
        const { body } = await RestAPI.get({ url: `/users/${id}/profile`, query: { with_mutual_guilds: false, with_mutual_friends_count: false } });
        FluxDispatcher.dispatch({ type: "USER_UPDATE", user: body.user });
        FluxDispatcher.dispatch({ type: "USER_PROFILE_FETCH_SUCCESS", userProfile: body });
    } catch { }
}

function errorText(e: any, fallback: string) {
    const errs = e?.body?.errors;
    const first = errs && Object.values(errs).map((v: any) => v?._errors?.[0]?.message).find(Boolean);
    return first ?? e?.body?.message ?? fallback;
}


function useElapsed() {
    const [start] = React.useState(() => Date.now());
    const [, tick] = React.useState(0);
    React.useEffect(() => {
        const t = setInterval(() => tick(n => n + 1), 1000);
        return () => clearInterval(t);
    }, []);
    const s = Math.floor((Date.now() - start) / 1000);
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

// Discord's own display name with its style (font, colours, effect)
// Discord's effect modes: 0 plain, 1 one still picture, 2 animated
const NAME_ANIMATED = 2;
const StyledName = findComponentByCodeLazy("userName:", "displayNameStyles:", "effectDisplayType:", "inProfile:", "boldFontOpacity:");

// Discord's "which theme am I in" context. It matters for the name: Discord makes its colours readable on the
// background, and this page is drawn outside Discord's own tree, where the default is the light theme
// (so white names turned black and yellow).
let ThemeContext: React.Context<any> | null = null;
waitFor((m: any) => m?.$$typeof && m._currentValue?.disableAdaptiveTheme !== undefined && m._currentValue.theme !== undefined, (m: any) => { ThemeContext = m; });

function InTheme({ context, theme, children }: { context: React.Context<any>; theme: string; children: any; }) {
    const outer = React.useContext(context);
    const value = React.useMemo(() => ({ ...outer, theme, key: `od-${theme}` }), [outer, theme]);
    return <context.Provider value={value}>{children}</context.Provider>;
}

function NameText({ user, name, styles: override, light }: { user: any; name: string; styles?: any; light?: boolean; }) {
    // an unsaved style (from Discord's picker) shows first; null means "removed"
    const styles = override !== undefined ? override : user.displayNameStyles;
    if (!styles) return <>{name}</>;
    const styled = <StyledName userName={name} displayNameStyles={styles} effectDisplayType={NAME_ANIMATED} loop shouldWrap inProfile />;
    return (
        <ErrorBoundary noop fallback={() => <>{name}</>}>
            {ThemeContext ? <InTheme context={ThemeContext} theme={light ? "light" : "dark"}>{styled}</InTheme> : styled}
        </ErrorBoundary>
    );
}

// a badge with a plain tooltip (only used if Discord's own badge row can't be found)
function Badge({ b }: { b: Shown; }) {
    return (
        <Tooltip text={b.title}>
            {(props: any) => <img {...props} className={b.wide ? "vc-od-card-badge-wide" : undefined} src={b.src} alt={b.title} />}
        </Tooltip>
    );
}

// Discord's own badge row: the same badges and the same big tooltips (picture, NITRO DIAMOND, "Subscriber since...")
// as on the member list card. It loads with the first profile card you open; until then the plain badges show.
let DiscordBadgeRow: any = null;
waitFor(filters.componentByCode("showPendingBadgeEdits:", "pendingLegacyUsernameDisabled:"), m => DiscordBadgeRow = m);

// Discord's own profile effect (falling petals, sparkles...), the same as on the real cards
let DiscordProfileEffect: any = null;
waitFor(filters.componentByCode(".shopPreview", "useThumbnail:"), m => DiscordProfileEffect = m);

// Discord's own profile frame (cat ears, a tail... around the whole card), the same as on the real cards
let DiscordProfileFrame: any = null;
waitFor(filters.componentByCode("filterLayer:", "settled:", ".layers"), m => DiscordProfileFrame = m);

// a profile only knows the id of its frame; the pictures and sizes come from Discord's shop data, loaded when needed
const ShopStore = findStoreLazy("CollectiblesCategoryStore");
const PurchaseStore = findStoreLazy("CollectiblesPurchaseStore");
const loadShopItem = findByCodeLazy("isFetchingProduct(", "isProductFetchBackedOff(");
function findFrame(sku: string | undefined): any {
    if (!sku) return null;
    for (const get of [() => (ShopStore as any).getProduct(sku), () => (PurchaseStore as any).getPurchase(sku)]) {
        try {
            const item = get()?.items?.[0];
            if (item?.layers) return item;
        } catch { }
    }
    return null;
}
function useFrame(saved: any): any {
    const sku: string | undefined = saved?.skuId;
    const [, update] = React.useReducer((n: number) => n + 1, 0);
    const frame = saved?.layers ? saved : findFrame(sku);
    const missing = !!sku && !frame;
    React.useEffect(() => {
        if (!missing) return;
        try { Promise.resolve(loadShopItem(sku)).then(update, () => { }); } catch { }
        // it can also arrive a bit later (your purchases, the shop)
        const t = setInterval(update, 1000), stop = setTimeout(() => clearInterval(t), 10000);
        return () => { clearInterval(t); clearTimeout(stop); };
    }, [sku, missing]);
    return frame;
}

// the avatar decoration picture (it is a bit bigger than the picture and sits on top of it)
const decorationURL = (d: any) => d?.asset ? `https://cdn.discordapp.com/avatar-decoration-presets/${d.asset}.png?size=160&passthrough=true` : null;

function RealBadges({ userId, fallback }: { userId: string; fallback: React.ReactNode; }) {
    const displayProfile = DisplayProfileUtils.useDisplayProfile(userId);
    if (!DiscordBadgeRow || !displayProfile) return <>{fallback}</>;
    return <DiscordBadgeRow displayProfile={displayProfile} onClose={() => { }} />;
}

// Discord's own pictures and names for normal emoji (the browser would draw the Windows ones)
const EmojiPictures = findByPropsLazy("getURL", "isEmojiDisabled");
const EmojiNames = findByPropsLazy("convertSurrogateToName");
function unicodeEmoji(char: string): { src?: string; label: string; } {
    let src: string | undefined, label = char;
    try { src = EmojiPictures.getURL(char) || undefined; } catch { }
    try { label = EmojiNames.convertSurrogateToName(char) || char; } catch { }
    return { src, label };
}

// the custom status emoji, like old Discord: 48px when there is no text, 20px before the text; its :name: on hover
function StatusEmoji({ emoji, big }: { emoji: any; big: boolean; }) {
    const normal = emoji.id ? null : unicodeEmoji(emoji.name);
    const label = normal ? normal.label : `:${emoji.name}:`;
    const src = normal ? normal.src : `https://cdn.discordapp.com/emojis/${emoji.id}.${emoji.animated ? "gif" : "webp"}?size=${big ? 96 : 44}`;
    const cls = "vc-od-card-status-emoji" + (big ? " vc-od-card-status-emoji-big" : "");
    return src
        ? <img className={cls} alt={label} data-od-tip={label} src={src} />
        : <span className={cls + " vc-od-card-status-emoji-text"} data-od-tip={label}>{emoji.name}</span>;
}

// A small black tooltip above anything with data-od-tip (the status emoji's :name:). It lives on the page itself,
// so the card's edges never cut it off.
let tipEl: HTMLDivElement | null = null;
function onTipOver(e: MouseEvent) {
    const t = (e.target as HTMLElement | null)?.closest?.<HTMLElement>("[data-od-tip]");
    if (!t?.dataset.odTip) return;
    if (!tipEl) { tipEl = document.createElement("div"); tipEl.className = "vc-od-tooltip"; document.body.append(tipEl); }
    tipEl.textContent = t.dataset.odTip;
    tipEl.style.display = "block";
    const r = t.getBoundingClientRect(), w = tipEl.offsetWidth;
    const x = Math.min(Math.max(r.left + r.width / 2, w / 2 + 8), innerWidth - w / 2 - 8);
    tipEl.style.left = `${x}px`;
    tipEl.style.top = `${r.top - 8}px`;
    tipEl.style.setProperty("--od-tip-arrow", `${r.left + r.width / 2 - x}px`);
}
function hideTip() { if (tipEl) tipEl.style.display = "none"; }
function onTipOut(e: MouseEvent) {
    const t = (e.target as HTMLElement | null)?.closest?.("[data-od-tip]");
    if (t && !t.contains(e.relatedTarget as Node) && tipEl) tipEl.style.display = "none";
}

// bio text with its links
function BioText({ text }: { text: string; }) {
    const parts = text.split(/(https?:\/\/[^\s]+)/g);
    return <>{parts.map((p, i) => /^https?:\/\//.test(p) ? <a key={i} href={p} target="_blank" rel="noreferrer noopener">{p}</a> : <React.Fragment key={i}>{p}</React.Fragment>)}</>;
}

// The old Discord preview card on Settings > Profiles, with the same sizes and colours as Discord had:
// banner (60px, 90px with profile colours, 120px with a picture), 80px picture with a ring, badges in a box,
// then the panel: name, status, a line, "Customizing My Profile" and the Example Button.
interface Extras { decoration?: any; nameStyles?: any; effectSku?: string | null; frame?: any; banner?: string | null; }
function OldCard({ user, profile, name, pronouns, bio, color, premium, theme: themeOverride, onAvatar, onBanner, extras }: { user: any; profile: any; name: string; pronouns: string; bio?: string; color: string; premium?: boolean; theme?: string[]; onAvatar?(): void; onBanner?(): void; extras?: Extras; }) {
    // decoration and effect: the unsaved choice if there is one (null = removed), else what you have now
    const decoration = decorationURL(extras && extras.decoration !== undefined ? extras.decoration : user.avatarDecoration);
    const effectSku = extras && extras.effectSku !== undefined ? extras.effectSku : profile?.profileEffect?.skuId ?? null;
    const frame = useFrame(extras && extras.frame !== undefined ? extras.frame : profile?.profileFrame);
    const bannerHash = profile?.banner ?? user.banner;
    // an unsaved banner (a picture you just chose, or null when you removed it) shows first
    const banner = extras && extras.banner !== undefined ? extras.banner
        : bannerHash ? `https://cdn.discordapp.com/banners/${user.id}/${bannerHash}.${bannerHash.startsWith("a_") ? "gif" : "png"}?size=600` : null;
    const badges = pickBadges(user, profile);
    const raw: number[] | undefined = profile?.themeColors;
    const theme = themeOverride ?? (Array.isArray(raw) && raw.length >= 2 ? [hexColor(raw[0]), hexColor(raw[1])] : undefined);
    const themed = !!theme;
    // light or dark card: the same rule Discord used (how bright the primary colour looks)
    const light = themed && brightness(theme![0]) >= 0.5;
    const elapsed = useElapsed();
    const status = useStateFromStores([PresenceStore as any], () => ((PresenceStore as any).getActivities?.(user.id) ?? []).find((a: any) => a.type === 4));
    const online = useStateFromStores([PresenceStore as any], () => (PresenceStore as any).getStatus?.(user.id) ?? "online");
    const style: any = themed ? { "--od-p": theme![0], "--od-a": theme![1], "--od-btn": buttonColor(theme![0]) } : undefined;
    const card = (
        <div className={"vc-od-card" + (banner || (premium && themed) ? " vc-od-card-tall" : "") + (themed ? " vc-od-card-themed" : "") + (light ? " vc-od-card-light" : "")} style={style}>
            <div className="vc-od-card-inside">
                <div className={"vc-od-card-banner" + (onBanner ? " vc-od-card-clickable" : "")} role={onBanner ? "button" : undefined} onClick={onBanner}
                    style={banner ? { backgroundImage: `url("${banner}")` } : { backgroundColor: themed ? theme![0] : color || "#5865f2" }}>
                    {onBanner && <div className="vc-od-card-banner-hint">Change Banner</div>}
                </div>
                <div className={"vc-od-card-avatar" + (onAvatar ? " vc-od-card-clickable" : "")} role={onAvatar ? "button" : undefined} onClick={onAvatar}>
                    <img src={user.getAvatarURL(undefined, 160, true)} alt="" />
                    {onAvatar && <div className="vc-od-card-avatar-hint"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M19.3 4.7a2.4 2.4 0 0 0-3.4 0L5 15.6V19h3.4L19.3 8.1a2.4 2.4 0 0 0 0-3.4Z" /></svg></div>}
                    {decoration && <img className="vc-od-card-deco" src={decoration} alt="" />}
                    <div className={"vc-od-card-status vc-od-status-" + online} />
                </div>
                {badges.length > 0 && (
                    <div className="vc-od-card-badges">
                        <ErrorBoundary noop fallback={() => <>{badges.map(b => <Badge key={b.key} b={b} />)}</>}>
                            <RealBadges userId={user.id} fallback={badges.map(b => <Badge key={b.key} b={b} />)} />
                        </ErrorBoundary>
                    </div>
                )}
                <div className="vc-od-card-inner">
                    <div className="vc-od-card-sec">
                        <div className="vc-od-card-name"><NameText user={user} name={name || user.globalName || user.username} styles={extras?.nameStyles} light={light} /></div>
                        <div className="vc-od-card-tag">{user.username}{pronouns ? ` \u2022 ${pronouns}` : ""}</div>
                    </div>
                    {(status?.state || status?.emoji) && (
                        <div className="vc-od-card-sec">
                            <div className="vc-od-card-status-text">
                                {status.emoji && <StatusEmoji emoji={status.emoji} big={!status.state} />}
                                {status.state}
                            </div>
                        </div>
                    )}
                    <div className="vc-od-card-divider" />
                    {bio?.trim() && (
                        <div className="vc-od-card-sec">
                            <div className="vc-od-card-title">Bio</div>
                            <div className="vc-od-card-bio"><BioText text={bio} /></div>
                        </div>
                    )}
                    <div className="vc-od-card-sec vc-od-card-sec-last">
                        <div className="vc-od-card-title">Customizing My Profile</div>
                        <div className="vc-od-card-activity">
                            <div className="vc-od-card-activity-icon"><img src={PENCIL} alt="" /></div>
                            <div className="vc-od-card-activity-content">
                                <div className="vc-od-card-activity-name">User Profile</div>
                                <div className="vc-od-card-activity-time"><span>{elapsed}</span> elapsed</div>
                            </div>
                        </div>
                        <div className="vc-od-card-example">Example Button</div>
                    </div>
                </div>
                {effectSku && DiscordProfileEffect && (
                    <div className="vc-od-card-effect" aria-hidden="true">
                        <ErrorBoundary noop>
                            <DiscordProfileEffect skuId={effectSku} restartKey={effectSku} />
                        </ErrorBoundary>
                    </div>
                )}
            </div>
        </div>
    );
    if (!frame || !DiscordProfileFrame) return card;
    // the frame sticks out of the card, so it goes around it, with room for the parts that stick out
    const frameVars: any = {
        "--od-frame-w": frame.innerWidth,
        "--od-frame-top": frame.overflowTop,
        "--od-frame-bottom": frame.overflowBottom
    };
    return (
        <div className="vc-od-card-framed" style={frameVars}>
            {card}
            <ErrorBoundary noop><DiscordProfileFrame key={frame.skuId} frame={frame} /></ErrorBoundary>
        </div>
    );
}

// The old Discord "Give your profile a fresh look" box at the top of Settings > Profiles
function ShopBox() {
    return (
        <div className="vc-od-shop" style={{ backgroundImage: `url("${SHOP_BG}")` }}>
            <div className="vc-od-shop-art" aria-hidden="true"><img src={SHOP_ART} alt="" /></div>
            <div className="vc-od-shop-text">
                <div className="vc-od-shop-title">Give your profile a fresh look</div>
                <div className="vc-od-shop-desc">Check out the latest avatar decorations and profile effects and collect your favorite styles.</div>
            </div>
            <button className="vc-od-shop-button" onClick={() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", keyCode: 27, bubbles: true })); NavigationRouter.transitionTo("/shop"); }}>Go to Shop</button>
        </div>
    );
}

// Change Banner: choose a picture (PNG, JPG, GIF or WebP, up to 10MB). It shows in the preview first and is saved
// with "Save Changes", like the other fields (Discord's own banner window only works inside its editor)
function chooseBanner(onPicked: (dataUrl: string) => void) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/png,image/jpeg,image/gif,image/webp";
    input.onchange = () => {
        const file = input.files?.[0];
        if (!file) return;
        if (!file.type.startsWith("image/")) return void showToast({ text: "Please choose a picture (PNG, JPG, GIF or WebP)", variant: "critical" });
        if (file.size > 10 * 1024 * 1024) return void showToast({ text: "Banners can be 10MB at most", variant: "critical" });
        const reader = new FileReader();
        reader.onload = () => onPicked(String(reader.result));
        reader.onerror = () => showToast({ text: "Could not read that picture", variant: "critical" });
        reader.readAsDataURL(file);
    };
    input.click();
}

// A Discord-style dropdown (the browser's own list looks out of place)
function GuildSelect({ guilds, value, onChange }: { guilds: any[]; value: string; onChange(id: string): void; }) {
    const [open, setOpen] = React.useState(false);
    const ref = React.useRef<HTMLDivElement>(null);
    React.useEffect(() => {
        if (!open) return;
        const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
        document.addEventListener("mousedown", close);
        return () => document.removeEventListener("mousedown", close);
    }, [open]);
    const icon = (g: any) => g.icon
        ? <img className="vc-od-select-icon" src={`https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png?size=48`} alt="" />
        : <span className="vc-od-select-icon vc-od-select-acronym">{(g.acronym ?? g.name.split(/\s+/).map((w: string) => w[0]).join("")).slice(0, 3)}</span>;
    const current = guilds.find(g => g.id === value);
    return (
        <div ref={ref} className={"vc-od-select" + (open ? " vc-od-select-open" : "")}>
            <div className="vc-od-select-value" role="button" tabIndex={0} onClick={() => setOpen(o => !o)} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") setOpen(o => !o); if (e.key === "Escape") setOpen(false); }}>
                {current ? <>{icon(current)}<span className="vc-od-select-name">{current.name}</span></> : <span className="vc-od-select-name">Select a server</span>}
                <svg className="vc-od-select-arrow" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.59 8.59 12 13.17 7.41 8.59 6 10l6 6 6-6z" /></svg>
            </div>
            {open && (
                <div className="vc-od-select-menu" role="listbox">
                    {guilds.map(g => (
                        <div key={g.id} role="option" aria-selected={g.id === value} className={"vc-od-select-option" + (g.id === value ? " vc-od-select-selected" : "")} onClick={() => { onChange(g.id); setOpen(false); }}>
                            {icon(g)}<span className="vc-od-select-name">{g.name}</span>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

function Field({ title, children, note, nitro }: { title: string; children: React.ReactNode; note?: string; nitro?: boolean; }) {
    return (
        <div className="vc-od-prof-field">
            <div className="vc-od-prof-title">{title}{nitro && <svg className="vc-od-prof-nitro" width="16" height="16" viewBox="0 0 24 24" aria-label="Nitro"><path fill="currentColor" d="M16.23 12c0 1.29-.95 2.25-2.22 2.25A2.18 2.18 0 0 1 11.8 12c0-1.29.95-2.25 2.22-2.25 1.27 0 2.22.96 2.22 2.25ZM23 12c0 5.01-4 9-8.99 9a8.93 8.93 0 0 1-8.75-6.9H3.34l-.9-4.2H5.3c.26-.96.68-1.89 1.21-2.7H1.89L1 3h12.74C19.13 3 23 6.99 23 12Zm-4.26 0c0-2.67-2.1-4.8-4.73-4.8A4.74 4.74 0 0 0 9.28 12c0 2.67 2.1 4.8 4.73 4.8a4.74 4.74 0 0 0 4.73-4.8Z" /></svg>}</div>
            {note && <div className="vc-od-prof-note">{note}</div>}
            {children}
        </div>
    );
}

function SaveBar({ onReset, onSave, saving }: { onReset(): void; onSave(): void; saving: boolean; }) {
    return (
        <div className="vc-od-prof-savebar">
            <span>Careful — you have unsaved changes!</span>
            <button className="vc-od-prof-link" onClick={onReset} disabled={saving}>Reset</button>
            <button className="vc-od-prof-save" onClick={onSave} disabled={saving}>{saving ? "Saving…" : "Save Changes"}</button>
        </div>
    );
}

function MainProfile({ user, profile }: { user: any; profile: any; }) {
    const nitro = (user.premiumType ?? 0) > 0;
    const theme: number[] | undefined = profile?.themeColors;
    const init = React.useMemo(() => ({
        name: user.globalName ?? "",
        pronouns: profile?.pronouns ?? "",
        bio: profile?.bio ?? "",
        color: hexColor(profile?.accentColor ?? user.accentColor),
        primary: hexColor(theme?.[0]),
        accent: hexColor(theme?.[1])
    }), [user.globalName, user.accentColor, profile?.pronouns, profile?.bio, profile?.accentColor, theme?.[0], theme?.[1]]);
    const [draft, setDraft] = React.useState(init);
    const [saving, setSaving] = React.useState(false);
    // Discord updates your profile in the background (it finishes loading, you save, another device changes it):
    // take the new values, but keep every field you are still editing
    const lastInit = React.useRef(init);
    React.useEffect(() => {
        const old = lastInit.current;
        lastInit.current = init;
        setDraft(d => {
            const next = { ...d };
            for (const k of Object.keys(init) as (keyof typeof init)[]) if (d[k] === old[k]) next[k] = init[k];
            return next;
        });
    }, [init]);
    // read the text right away: by the time React runs the update, the event is already gone (that blanked the page)
    const set = (k: keyof typeof init) => (e: any) => { const value = e.currentTarget.value; setDraft(d => ({ ...d, [k]: value })); };
    const setColor = (k: "primary" | "accent" | "color", hex: string) => setDraft(d => ({ ...d, [k]: hex.toLowerCase() }));
    // a banner you chose (a picture) or removed (null), not saved yet; undefined = unchanged
    const [bannerDraft, setBannerDraft] = React.useState<string | null | undefined>(undefined);
    const ownDirty = (Object.keys(init) as (keyof typeof init)[]).some(k => draft[k] !== init[k]) || bannerDraft !== undefined;
    // what you picked in Discord's pickers (decoration, nameplate, effect, name style) and haven't saved yet
    const { pending, unsaved: discordDirty } = usePending();
    const dirty = ownDirty || discordDirty;
    const extras: Extras = {
        decoration: pending.pendingAvatarDecoration,
        nameStyles: pending.pendingDisplayNameStyles,
        effectSku: pending.pendingProfileEffect === undefined ? undefined : pending.pendingProfileEffect?.skuId ?? null,
        frame: pending.pendingProfileFrame,
        banner: bannerDraft
    };
    const pickBanner = () => chooseBanner(setBannerDraft);
    async function reset() {
        setDraft(init);
        setBannerDraft(undefined);
        if (discordDirty) {
            setSaving(true);
            await runEditorButton("Reset");
            setSaving(false);
        }
    }
    async function save() {
        setSaving(true);
        try {
            if (ownDirty) await saveOwn();
            if (hasDiscordChanges() && !await runEditorButton("Save")) throw new Error("Not saved: your new decoration / nameplate / effect / frame / name style was cleared, pick it again and press Save Changes");
            await refreshProfile(user.id);
            showToast({ text: "Profile saved", variant: "success" });
        } catch (e) {
            showToast({ text: errorText(e, (e as any)?.message || "Could not save your profile"), variant: "critical" });
        }
        setSaving(false);
    }
    async function saveOwn() {
        if (bannerDraft !== undefined) {
            const { body } = await RestAPI.patch({ url: "/users/@me", body: { banner: bannerDraft } });
            FluxDispatcher.dispatch({ type: "CURRENT_USER_UPDATE", user: body });
            setBannerDraft(undefined);
        }
        {
            if (draft.name !== init.name) {
                const { body } = await RestAPI.patch({ url: "/users/@me", body: { global_name: draft.name.trim() || null } });
                FluxDispatcher.dispatch({ type: "CURRENT_USER_UPDATE", user: body });
            }
            const changes: Record<string, any> = {};
            if (draft.pronouns !== init.pronouns) changes.pronouns = draft.pronouns;
            if (draft.bio !== init.bio) changes.bio = draft.bio;
            if (draft.color !== init.color) changes.accent_color = draft.color ? parseInt(draft.color.slice(1), 16) : null;
            if (draft.primary !== init.primary || draft.accent !== init.accent) {
                const p = draft.primary || draft.accent, a = draft.accent || draft.primary;
                changes.theme_colors = p ? [parseInt(p.slice(1), 16), parseInt(a.slice(1), 16)] : null;
            }
            if (Object.keys(changes).length) await RestAPI.patch({ url: "/users/@me/profile", body: changes });
        }
    }

    // the picture's colours: the default Nitro colours and, with 3 more made from them, the 5 suggested colours (old Discord)
    const palette = useAvatarPalette(user.getAvatarURL(undefined, 80, false));
    const suggested = React.useMemo(() => palette ? [palette[0], palette[1] ?? palette[0], ...complementary(palette[0])] : undefined, [palette]);
    const primary = draft.primary || draft.accent || palette?.[0] || "#5865f2";
    const accent = draft.accent || draft.primary || palette?.[1] || palette?.[0] || "#5865f2";
    return (
        <>
        <div className="vc-od-prof-columns">
            <div className="vc-od-prof-form">
                <Field title="Display Name">
                    <input className="vc-od-prof-input" value={draft.name} maxLength={32} placeholder={user.username} onChange={set("name")} />
                </Field>
                <Field title="Display Name Style">
                    <button className="vc-od-prof-button" onClick={() => openPicker("Change Display Name Style")}>Change Style</button>
                </Field>
                <Field title="Pronouns">
                    <input className="vc-od-prof-input" value={draft.pronouns} maxLength={40} placeholder="Add your pronouns" onChange={set("pronouns")} />
                </Field>
                <Field title="Avatar">
                    <div className="vc-od-prof-buttons">
                        <button className="vc-od-prof-button" onClick={pickAndUpload}>Change Avatar</button>
                        {user.avatar && <button className="vc-od-prof-link" onClick={confirmDelete}>Remove Avatar</button>}
                    </div>
                </Field>
                <Field title="Avatar Decoration">
                    <button className="vc-od-prof-button" onClick={() => openPicker("Change Avatar Decoration")}>Change Decoration</button>
                </Field>
                <Field title="Nameplate">
                    <button className="vc-od-prof-button" onClick={() => openPicker("Change Nameplate")}>Change Nameplate</button>
                </Field>
                <Field title="Profile Effect">
                    <button className="vc-od-prof-button" onClick={() => openPicker("Change Profile Effect")}>Change Effect</button>
                </Field>
                <Field title="Profile Frame">
                    <button className="vc-od-prof-button" onClick={() => openPicker("Change Profile Frame")}>Change Frame</button>
                </Field>
                {nitro ? (
                    <>
                        <Field title="Profile Banner" nitro>
                            <div className="vc-od-prof-buttons">
                                <button className="vc-od-prof-button" onClick={pickBanner}>Change Banner</button>
                                {(bannerDraft !== undefined ? bannerDraft : profile?.banner ?? user.banner) && <button className="vc-od-prof-link" onClick={() => setBannerDraft(null)}>Remove Banner</button>}
                            </div>
                        </Field>
                        <Field title="Profile Theme" nitro>
                            <div className="vc-od-prof-swatches">
                                <ColorSwatch color={primary} onChange={hex => setColor("primary", hex)} label="Primary" suggested={suggested} />
                                <ColorSwatch color={accent} onChange={hex => setColor("accent", hex)} label="Accent" suggested={suggested} />
                            </div>
                        </Field>
                    </>
                ) : (
                    <Field title="Banner Color">
                        <div className="vc-od-prof-swatches">
                            <ColorSwatch color={draft.color || palette?.[0] || "#5865f2"} onChange={hex => setColor("color", hex)} suggested={suggested} />
                        </div>
                    </Field>
                )}
                <Field title="Bio" note="You can use markdown and links if you'd like.">
                    <div className="vc-od-prof-textarea-wrap">
                        <textarea className="vc-od-prof-input vc-od-prof-textarea" value={draft.bio} maxLength={190} onChange={set("bio")} />
                        <span className="vc-od-prof-count">{190 - draft.bio.length}</span>
                    </div>
                </Field>
            </div>
            <div className="vc-od-prof-preview">
                <div className="vc-od-prof-title">Preview</div>
                <OldCard user={user} profile={profile} name={draft.name} pronouns={draft.pronouns} bio={draft.bio} color={draft.color} extras={extras}
                    theme={nitro && (draft.primary || draft.accent || palette) ? [primary, accent] : undefined} premium={nitro}
                    onAvatar={pickAndUpload} onBanner={nitro ? pickBanner : undefined} />
            </div>
        </div>
        {dirty && <SaveBar saving={saving} onReset={reset} onSave={save} />}
        </>
    );
}

function ServerProfile({ user, profile }: { user: any; profile: any; }) {
    const guilds = useStateFromStores([GuildStore as any], () => Object.values((GuildStore as any).getGuilds() ?? {}) as any[])
        .sort((a, b) => a.name.localeCompare(b.name));
    const [guildId, setGuildId] = React.useState<string>(() => SelectedGuildStore.getGuildId() ?? guilds[0]?.id ?? "");
    const member = useStateFromStores([GuildMemberStore as any], () => guildId ? (GuildMemberStore as any).getMember(guildId, user.id) : null, [guildId]);
    const init = member?.nick ?? "";
    const [nick, setNick] = React.useState(init);
    const [saving, setSaving] = React.useState(false);
    // another server: its nickname; same server updated in the background: keep what you are typing
    const lastNick = React.useRef({ guildId, init });
    React.useEffect(() => {
        const old = lastNick.current;
        lastNick.current = { guildId, init };
        setNick(n => old.guildId !== guildId || n === old.init ? init : n);
    }, [init, guildId]);

    async function save() {
        setSaving(true);
        try {
            await RestAPI.patch({ url: `/guilds/${guildId}/members/@me`, body: { nick: nick.trim() || null } });
            showToast({ text: "Server nickname saved", variant: "success" });
        } catch (e) {
            showToast({ text: errorText(e, "Could not change your nickname"), variant: "critical" });
        }
        setSaving(false);
    }

    if (!guilds.length) return <div className="vc-od-prof-note">You are not in any server yet.</div>;
    return (
        <>
        <div className="vc-od-prof-columns">
            <div className="vc-od-prof-form">
                <div className="vc-od-prof-note vc-od-prof-intro">Show who you are with different profiles for each of your servers.</div>
                <Field title="Choose a Server">
                    <GuildSelect guilds={guilds} value={guildId} onChange={setGuildId} />
                </Field>
                <Field title="Server Nickname">
                    <input className="vc-od-prof-input" value={nick} maxLength={32} placeholder={user.globalName ?? user.username} onChange={e => setNick(e.currentTarget.value)} />
                </Field>
                <Field title="Server Avatar, Banner & Bio" nitro note="These open Discord's own profile editor.">
                    <button className="vc-od-prof-button" onClick={openDiscordEditor}>Open Profile Editor</button>
                </Field>
            </div>
            <div className="vc-od-prof-preview">
                <div className="vc-od-prof-title">Preview</div>
                <OldCard user={user} profile={profile} name={nick || user.globalName || ""} pronouns={profile?.pronouns ?? ""} bio={profile?.bio ?? ""} color={hexColor(profile?.accentColor ?? user.accentColor)} />
            </div>
        </div>
        {nick !== init && <SaveBar saving={saving} onReset={() => setNick(init)} onSave={save} />}
        </>
    );
}

function ProfilesPage() {
    const user = useStateFromStores([UserStore], () => UserStore.getCurrentUser());
    const profile = useStateFromStores([UserProfileStore], () => user && UserProfileStore.getUserProfile(user.id));
    const [tab, setTab] = React.useState<"main" | "server">("main");
    React.useEffect(() => {
        if (user && !profile) fetchUserProfile(user.id).catch(() => { });
    }, [user?.id, profile]);
    if (!user) return null;
    return (
        <div className="vc-od-prof-page">
            <h2 className="vc-od-prof-heading">Profiles</h2>
            <div className="vc-od-prof-tabs" role="tablist">
                <div role="tab" aria-selected={tab === "main"} className={"vc-od-prof-tab" + (tab === "main" ? " vc-od-prof-tab-on" : "")} onClick={() => setTab("main")}>User Profile</div>
                <div role="tab" aria-selected={tab === "server"} className={"vc-od-prof-tab" + (tab === "server" ? " vc-od-prof-tab-on" : "")} onClick={() => setTab("server")}>Server Profiles</div>
            </div>
            <ShopBox />
            {tab === "main" ? <MainProfile user={user} profile={profile} /> : <ServerProfile user={user} profile={profile} />}
        </div>
    );
}

function renderProfiles() {
    const item = document.querySelector<HTMLElement>(`.${PROFILES_ITEM}`);
    const content = document.querySelector<HTMLElement>(".content_3Rvb29");
    if (!item || !content) profilesOpen = false;
    item?.classList.toggle("active_xyJHva", profilesOpen);
    item?.closest(".container_NdjzJd")?.classList.toggle("vc-od-profiles-on", profilesOpen);
    content?.classList.toggle("vc-od-profiles-on", profilesOpen);

    if (profilesOpen && content) {
        if (profilesRoot?.el.parentElement === content) return;
        removeProfilesPage();
        const el = document.createElement("div");
        el.className = "vc-od-profiles";
        for (const type of ["keydown", "keypress", "keyup"]) el.addEventListener(type, e => { if ((e as KeyboardEvent).key !== "Escape") e.stopPropagation(); });
        content.append(el);
        const root = createRoot(el);
        root.render(<ErrorBoundary><ProfilesPage /></ErrorBoundary>);
        profilesRoot = { el, root };
    } else {
        removeProfilesPage();
    }
}

function removeProfilesPage() {
    if (!profilesRoot) return;
    profilesRoot.root.unmount();
    profilesRoot.el.remove();
    profilesRoot = null;
}

function syncProfilesItem() {
    const accLi = document.querySelector<HTMLElement>('.item_xyJHva[data-list-item-id="settings-sidebar___account_panel"]')?.closest<HTMLElement>("li");
    if (!accLi) {
        profilesOpen = false;
        if (profilesRoot && !profilesRoot.el.isConnected) removeProfilesPage();
        return;
    }
    let li = document.querySelector<HTMLElement>(`.${PROFILES_ITEM}`)?.closest<HTMLElement>("li") ?? null;
    if (!li) {
        li = document.createElement("li");
        li.className = accLi.className;
        const item = document.createElement("div");
        item.className = `item_xyJHva ${PROFILES_ITEM}`;
        item.setAttribute("role", "link");
        item.tabIndex = 0;
        // the same parts as Discord's own items: a 20px icon (a profile card) and the name
        const content = document.createElement("div");
        content.className = "itemContent_xyJHva";
        content.innerHTML = '<svg class="icon_xyJHva" aria-hidden="true" role="img" width="20" height="20" viewBox="0 0 24 24"><path fill="currentColor" fill-rule="evenodd" d="M5 2a3 3 0 0 0-3 3v14a3 3 0 0 0 3 3h14a3 3 0 0 0 3-3V5a3 3 0 0 0-3-3H5Zm7 3.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7ZM6 19.2c0-2.9 2.7-4.9 6-4.9s6 2 6 4.9v.3c0 .3-.2.5-.5.5h-11a.5.5 0 0 1-.5-.5v-.3Z"/></svg>';
        const label = document.createElement("div");
        label.className = "body-md/medium_RAOoio";
        label.setAttribute("data-text-variant", "body-md/medium");
        label.style.color = "currentcolor";
        label.textContent = "Profiles";
        content.append(label);
        item.append(content);
        item.onclick = () => { profilesOpen = true; renderProfiles(); };
        item.onkeydown = e => { if (e.key === "Enter") item.click(); };
        li.append(item);
    }
    if (accLi.nextElementSibling !== li) accLi.after(li);

    // clicking any other item in the menu closes our page
    const sidebar = accLi.closest<HTMLElement>(".sidebar_cR4ic2");
    if (sidebar && !sidebar.dataset.odProfiles) {
        sidebar.dataset.odProfiles = "1";
        sidebar.addEventListener("click", e => {
            const it = (e.target as HTMLElement).closest(".item_xyJHva");
            if (it && !it.classList.contains(PROFILES_ITEM) && profilesOpen) {
                profilesOpen = false;
                renderProfiles();
            }
        }, true);
    }
    renderProfiles();
}

// Profile cards with a banner picture are taller. Discord gives them no class for it, and reading the
// inline style from the theme (:has([style*=...])) made every click slow, so the plugin marks them instead.
function markBanner(card: HTMLElement) {
    const banner = card.querySelector<HTMLElement>(card.classList.contains("user-profile-modal-v2") ? ".profileHeader_s3DB6Y .banner_s9bWOi" : ".banner_s9bWOi");
    const has = !!banner && banner.style.backgroundImage.includes("url(");
    if (card.classList.contains("vc-od-banner-img") !== has) card.classList.toggle("vc-od-banner-img", has);
}

function syncBannerClass() {
    for (const card of document.querySelectorAll<HTMLElement>(".user-profile-popout, .user-profile-modal-v2")) {
        markBanner(card);
        // the picture can arrive a moment after the card opens
        if (!card.dataset.odBanner) {
            card.dataset.odBanner = "1";
            for (const ms of [250, 800, 2000]) setTimeout(() => card.isConnected && markBanner(card), ms);
        }
    }
}

// Custom status: Discord shows it in a bubble next to the picture. Old Discord showed it as a line
// under the name, so a copy goes there (the bubble stays, hidden, so clicking the line still opens it).
// Discord draws the status bubble twice: ".referenceContainer" is only an invisible copy it measures, the real
// bubble you can click is ".container". On your own card a click on our line or menu item is passed to the real one,
// which opens Discord's "Set your status" window. On someone else's card the first button in there is React, which
// sends them a DM, so a click never goes there by itself: it opens a small menu (Copy, React, Reply) instead.
function clickRealStatus(card: HTMLElement, headerSel: string) {
    const real = card.querySelector<HTMLElement>(`${headerSel} .container_rmCN9_`) ?? card.querySelector<HTMLElement>(".container_rmCN9_");
    const target = real?.querySelector<HTMLElement>('[role="button"], button') ?? real?.querySelector<HTMLElement>(".content_rmCN9_") ?? real;
    if (!target) return false;
    target.click();
    return true;
}

// whose card this is (from Discord's own data on the page)
function cardUserId(card: Element | null): string | null {
    const el = card as any;
    const key = el && Object.keys(el).find(k => k.startsWith("__reactFiber"));
    for (let f = key ? el[key] : null, i = 0; f && i < 25; f = f.return, i++) {
        const p = f.memoizedProps;
        const id = p?.user?.id ?? p?.userId;
        if (typeof id === "string") return id;
    }
    return null;
}

let statusMenu: HTMLElement | null = null;
function closeStatusMenu() {
    statusMenu?.remove();
    statusMenu = null;
    document.removeEventListener("mousedown", onStatusMenuOutside, true);
    document.removeEventListener("keydown", onStatusMenuKey, true);
    document.removeEventListener("scroll", closeStatusMenu, true);
}
function onStatusMenuOutside(e: MouseEvent) { if (!statusMenu?.contains(e.target as Node)) closeStatusMenu(); }
function onStatusMenuKey(e: KeyboardEvent) { if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); closeStatusMenu(); } }

async function copyStatus(text: string, what: string) {
    try {
        await navigator.clipboard.writeText(text);
        showToast({ text: `${what} copied`, variant: "success" });
    } catch {
        showToast({ text: "Could not copy", variant: "critical" });
    }
}

// Someone else's status: copy the emoji or the text, or React / Reply (only friends have those two, like on Discord)
function openStatusMenu(card: HTMLElement, headerSel: string, source: HTMLElement, x: number, y: number) {
    closeStatusMenu();
    const img = source.querySelector<HTMLImageElement>("img");
    const text = (source.querySelector(".statusText_rmCN9_") ?? source).textContent?.trim() ?? "";
    const customId = img?.dataset.id || img?.src.match(/\/emojis\/(\d+)/)?.[1];
    const items: { label: string; hint?: string; line?: boolean; run(): void; }[] = [];
    if (img) {
        const name = (img.dataset.name || img.alt).replace(/^:|:$/g, "");
        // a normal emoji is copied as itself, a server emoji as :name: (Discord turns it back into the emoji)
        items.push({ label: "Copy Emoji", run: () => copyStatus(customId ? `:${name}:` : name, "Emoji") });
        if (customId) items.push({ label: "Copy Emoji Picture Link", run: () => copyStatus(img.src.replace(/([?&]size=)\d+/, (_, p) => p + "96"), "Link") });
    }
    if (text) items.push({ label: "Copy Text", run: () => copyStatus(text, "Status") });
    const buttons = card.querySelectorAll<HTMLElement>(`${headerSel} .container_rmCN9_ .popover_yDAPhH .button_yDAPhH`);
    if (buttons[0]) items.push({ label: "React", hint: "Sends them a DM", line: true, run: () => buttons[0].click() });
    if (buttons[1]) items.push({ label: "Reply", hint: "Sends them a DM", run: () => buttons[1].click() });

    const menu = document.createElement("div");
    menu.className = "vc-od-status-menu";
    menu.setAttribute("role", "menu");
    for (const it of items) {
        if (it.line) menu.append(Object.assign(document.createElement("div"), { className: "vc-od-status-menu-line" }));
        const b = document.createElement("button");
        b.type = "button";
        b.className = "vc-od-status-menu-item";
        b.setAttribute("role", "menuitem");
        b.append(Object.assign(document.createElement("span"), { textContent: it.label }));
        if (it.hint) b.append(Object.assign(document.createElement("small"), { textContent: it.hint }));
        b.onclick = e => { e.stopPropagation(); closeStatusMenu(); it.run(); };
        menu.append(b);
    }
    // it belongs to the card (so a click in it does not count as a click outside, which closes the card), but shows
    // above everything, so the card's edges never cut it off
    menu.setAttribute("popover", "manual");
    card.append(menu);
    (menu as any).showPopover?.();
    menu.style.left = `${Math.max(8, Math.min(x, innerWidth - menu.offsetWidth - 8))}px`;
    menu.style.top = `${Math.max(8, Math.min(y, innerHeight - menu.offsetHeight - 8))}px`;
    statusMenu = menu;
    document.addEventListener("mousedown", onStatusMenuOutside, true);
    document.addEventListener("keydown", onStatusMenuKey, true);
    document.addEventListener("scroll", closeStatusMenu, true);
}

// the three places with a status: the small card, the big profile, and the profile next to a DM
const STATUS_PLACES = [
    { card: "user-profile-modal-v2", header: ".profileHeader_s3DB6Y", place: ".profileBody_s3DB6Y > :first-child" },
    { card: "user-profile-sidebar", header: ".header_S_xUx6", place: ".info_A7qlid > :first-child" },
    { card: "user-profile-popout", header: ".header_NOlkhE", place: ":is(.body_NOlkhE, .body_nitlyF) > :first-child" }
];
function syncStatusLine() {
    for (const card of document.querySelectorAll<HTMLElement>(".user-profile-popout, .user-profile-modal-v2, .user-profile-sidebar")) {
        const spot = STATUS_PLACES.find(s => card.classList.contains(s.card))!;
        const bubble = card.querySelector<HTMLElement>(`${spot.header} :is(.referenceContainer_rmCN9_, .container_rmCN9_)`);
        const place = card.querySelector<HTMLElement>(spot.place);
        let line = card.querySelector<HTMLElement>(".vc-od-status");
        // no status: Discord only shows a "What's on your mind?" prompt there; old Discord showed nothing,
        // so no line (and no empty space) at all
        if (!bubble || !place || bubble.querySelector(".addStatusPrompt_rmCN9_, .italicPrompt_rmCN9_")) { line?.remove(); continue; }
        // the bubble keeps more than one copy of the text inside: take only the first one
        const source = bubble.querySelector<HTMLElement>(".content_rmCN9_") ?? bubble.querySelector<HTMLElement>(".outer_rmCN9_") ?? bubble;
        const userId = cardUserId(card);
        const own = !!userId && userId === UserStore.getCurrentUser()?.id;
        const key = userId + "|" + source.textContent + "|" + [...source.querySelectorAll("img")].map(i => i.src).join(",");
        if (line && line.dataset.key === key && line.parentElement === place) continue;
        line?.remove();
        line = document.createElement("div");
        const onlyEmoji = !source.textContent?.trim() && !!source.querySelector("img");
        line.className = "vc-od-status" + (onlyEmoji ? " vc-od-status-big" : "") + (own ? "" : " vc-od-status-other");
        line.dataset.key = key;
        line.append(...[...source.childNodes].map(n => n.cloneNode(true)));
        for (const img of line.querySelectorAll<HTMLImageElement>("img[alt]")) if (img.alt.trim()) img.dataset.odTip = img.alt;
        // big emoji: a sharper copy of the picture (Discord loads it at 44px)
        if (onlyEmoji) for (const img of line.querySelectorAll<HTMLImageElement>("img")) img.src = img.src.replace(/([?&]size=)\d+/, (_, p) => p + "96");
        line.onclick = e => {
            if (own) return void clickRealStatus(card, spot.header);
            // selecting the text with the mouse is not a click
            const picked = getSelection();
            if (picked && !picked.isCollapsed && (e.currentTarget as Node).contains(picked.anchorNode)) return;
            openStatusMenu(card, spot.header, source, e.clientX, e.clientY);
        };
        place.append(line);
    }
}

// Your account menu (click your picture at the bottom): the card part is hidden there, so the custom status gets
// its own line in the menu, like old Discord: your status (or "Set Custom Status"); a click opens Discord's status window
const SMILE = '<path fill="currentColor" fill-rule="evenodd" d="M12 23a11 11 0 1 0 0-22 11 11 0 0 0 0 22ZM8.5 10.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm8.5-1.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Zm-9.5 4.4a1 1 0 0 0-.9 1.4A5.5 5.5 0 0 0 12 17.5a5.5 5.5 0 0 0 5.4-2.7 1 1 0 0 0-.9-1.4h-9Z"/>';
function syncStatusMenuItem() {
    for (const card of document.querySelectorAll<HTMLElement>(".user-profile-popout")) {
        const menus = card.querySelector<HTMLElement>(".menus_nitlyF");
        if (!menus) continue;
        // Edit Profile is a menu line, or (newer menus) its own button above the menu
        const edit = [...card.querySelectorAll<HTMLElement>(".body_nitlyF *")].find(e => e.childElementCount === 0 && e.textContent?.trim() === "Edit Profile" && !e.closest(".vc-od-status-item"));
        const editLine = edit?.closest<HTMLElement>(".menuItem_nitlyF");
        const editItem = editLine ?? edit?.closest<HTMLElement>(".editProfileButton_nitlyF") ?? edit?.closest<HTMLElement>('button, [role="button"], [role="menuitem"]');
        // the status line is a copy of a menu line: Edit Profile's, or a plain one when Edit Profile is a button
        // (a line with one short label and no arrow, like Badges or Copy User ID, not Checkpoint with its long text)
        const leafText = (li: Element) => {
            const leaves = [...li.querySelectorAll(".menuItemLabel_nitlyF *, .menuItemLabel_nitlyF")].filter(e => e.childElementCount === 0 && e.textContent?.trim());
            return leaves.length === 1 ? leaves[0].textContent!.trim() : null;
        };
        const template = editLine ?? [...menus.querySelectorAll<HTMLElement>(".menuItem_nitlyF:not(.vc-od-status-item)")]
            .find(li => !li.querySelector(".submenuIconWrapper_nitlyF, img") && leafText(li));
        if (!edit || !editItem || !template) continue;
        const bubble = card.querySelector<HTMLElement>(".header_NOlkhE :is(.referenceContainer_rmCN9_, .container_rmCN9_)");
        const source = bubble?.querySelector<HTMLElement>(".content_rmCN9_");
        const isPrompt = !source || !!bubble?.querySelector(".addStatusPrompt_rmCN9_, .italicPrompt_rmCN9_");
        const key = isPrompt ? "-" : source!.textContent + "|" + [...source!.querySelectorAll("img")].map(i => i.src).join(",");
        // our line may sit outside the menu (above the Edit Profile button), so look in the whole card; never keep more than one
        const ours = [...card.querySelectorAll<HTMLElement>(".vc-od-status-item")];
        ours.slice(1).forEach(e => e.remove());
        let item: HTMLElement | undefined = ours[0];
        if (item && item.dataset.key === key && item.nextElementSibling === editItem) continue;
        item?.remove();
        item = template.cloneNode(true) as HTMLElement;
        item.classList.add("vc-od-status-item");
        item.dataset.key = key;
        item.removeAttribute("id");
        const labelText = editLine ? "Edit Profile" : leafText(template);
        const label = [...item.querySelectorAll<HTMLElement>("*")].find(e => e.childElementCount === 0 && e.textContent?.trim() === labelText);
        if (label) {
            label.textContent = "";
            if (isPrompt) label.textContent = "Set Custom Status";
            else {
                label.append(...[...source!.childNodes].map(n => n.cloneNode(true)));
                label.classList.add("vc-od-status-item-text");
                for (const img of label.querySelectorAll<HTMLImageElement>("img[alt]")) if (img.alt.trim()) img.dataset.odTip = img.alt;
            }
        }
        const icon = item.querySelector("svg");
        if (icon) { icon.setAttribute("viewBox", "0 0 24 24"); icon.innerHTML = SMILE; }
        item.onclick = e => {
            e.preventDefault();
            e.stopPropagation();
            clickRealStatus(card, ".header_NOlkhE");
        };
        editItem.before(item);
    }
}

// Big profile: the old "User Info" tab before Discord's own tabs. While it is open the panel shows
// your info (bio, member since, note...); clicking one of Discord's tabs shows that tab instead.
function syncUserInfoTab() {
    for (const card of document.querySelectorAll<HTMLElement>(".user-profile-modal-v2")) {
        const list = card.querySelector<HTMLElement>(".container_y4ZEM5 [role=\"tablist\"]");
        if (!list) continue;
        let tab = list.querySelector<HTMLElement>(".vc-od-uinfo");
        if (!tab) {
            tab = document.createElement("div");
            tab.className = "tabBarItem_y4ZEM5 item_6zZYhF vc-od-uinfo";
            tab.setAttribute("role", "tab");
            tab.tabIndex = 0;
            const text = document.createElement("div");
            text.className = "itemText_6zZYhF";
            text.textContent = "User Info";
            tab.append(text);
            tab.onclick = () => card.removeAttribute("data-od-tab");
            tab.onkeydown = e => { if (e.key === "Enter") card.removeAttribute("data-od-tab"); };
            list.prepend(tab);
        } else if (list.firstElementChild !== tab) list.prepend(tab);
        if (!list.dataset.odTabs) {
            list.dataset.odTabs = "1";
            list.addEventListener("click", e => {
                const t = (e.target as HTMLElement).closest('[role="tab"]');
                if (t && !t.classList.contains("vc-od-uinfo")) card.setAttribute("data-od-tab", "other");
            }, true);
        }
        tab.setAttribute("aria-selected", String(!card.hasAttribute("data-od-tab")));
    }
}

// "Message" in the ⋮ menu of the big profile (the Message icon next to Add Friend is hidden by the theme)
function profileUserId(): string | null {
    return cardUserId(document.querySelector(".user-profile-modal-v2"));
}
// Discord now wants { recipientIds } here: given just the id (the old way) it made a group with only you in it
function openDM(userId: string) {
    const actions = ChannelActionCreators as any;
    try { actions.openPrivateChannel({ recipientIds: userId }); }
    catch { actions.openPrivateChannel(userId); }
}
const profileMenuPatch = (children: any[]) => {
    const id = profileUserId();
    if (!id || id === UserStore.getCurrentUser()?.id) return;
    children.unshift(
        <Menu.MenuGroup>
            <Menu.MenuItem id="vc-od-message" label="Message" action={() => {
                openDM(id);
                document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", keyCode: 27, bubbles: true }));
            }} />
        </Menu.MenuGroup>
    );
};

let observer: MutationObserver | null = null;
let stepTimer: ReturnType<typeof setTimeout> | null = null;

export default definePlugin({
    name: "OldProfileCard",
    description: "Profile part of OldDiscordTheme: Settings > Profiles (old Discord) with the old preview card, status under the name, User Info tab on the big profile.",
    authors: [{ name: "badr", id: 0n }],
    contextMenus: { "user-profile-overflow-menu": profileMenuPatch },

    start() {
        enableStyle(style);
        document.addEventListener("mouseover", onTipOver);
        document.addEventListener("mouseout", onTipOut);
        document.addEventListener("mousedown", hideTip, true);
        document.addEventListener("scroll", hideTip, true);
        // Checks at most every 150ms (not every frame), so clicking stays smooth
        const run = () => {
            stepTimer = null;
            for (const step of [syncProfilesItem, syncPickerMode, syncBannerClass, syncStatusLine, syncStatusMenuItem, syncUserInfoTab]) {
                try { step(); } catch (e) { console.error("[OldProfileCard]", e); }
            }
        };
        // changes inside a profile tab page (Discord adding thousands of Wishlist cards) are not ours to look at:
        // skipping them keeps a big Wishlist from slowing everything down
        const insideTabPage = (n: Node) => !!(n instanceof Element ? n : n.parentElement)?.closest(".tabBarPanel_y4ZEM5, .cards_5rJzHy");
        observer = new MutationObserver(records => {
            if (stepTimer) return;
            if (records.every(r => insideTabPage(r.target))) return;
            stepTimer = setTimeout(run, 150);
        });
        observer.observe(document.body, { childList: true, subtree: true });
        document.addEventListener("click", onEditProfileClick, true);
        document.documentElement.setAttribute("data-vc-od", "");
        run();
    },

    stop() {
        disableStyle(style);
        document.removeEventListener("mouseover", onTipOver);
        document.removeEventListener("mouseout", onTipOut);
        document.removeEventListener("mousedown", hideTip, true);
        document.removeEventListener("scroll", hideTip, true);
        closeStatusMenu();
        tipEl?.remove();
        tipEl = null;
        observer?.disconnect();
        observer = null;
        if (stepTimer) clearTimeout(stepTimer);
        stepTimer = null;
        document.removeEventListener("click", onEditProfileClick, true);
        document.documentElement.removeAttribute("data-vc-od");
        document.querySelectorAll(".vc-od-status-item").forEach(e => e.remove());
        document.documentElement.removeAttribute("data-vc-od-picker");
        document.documentElement.removeAttribute("data-vc-od-saving");
        pickerState = null;
        profilesOpen = false;
        removeProfilesPage();
        document.querySelectorAll(`.${PROFILES_ITEM}`).forEach(el => el.closest("li")?.remove());
        document.querySelectorAll(".vc-od-profiles-on").forEach(el => el.classList.remove("vc-od-profiles-on"));
        document.querySelectorAll(".vc-od-status, .vc-od-uinfo").forEach(el => el.remove());
        document.querySelectorAll("[data-od-tab]").forEach(el => el.removeAttribute("data-od-tab"));
        document.querySelectorAll(".vc-od-banner-img").forEach(el => el.classList.remove("vc-od-banner-img"));
    }
});
