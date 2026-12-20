# OldDiscordTheme

**English** | [العربية](Languages/README.ar.md)

A [Vencord](https://vencord.dev) theme that brings back the old Discord look: the old layout and the old profile cards.
New Discord features are not removed, they are only restyled.

---

## What's inside

| File | What it is |
| --- | --- |
| [`main.css`](main.css) | **The whole theme.** It loads the two files in `components/` with `@import`. Use this one if you are not sure. |
| [`components/layout.theme.css`](components/layout.theme.css) | Only the layout (see below). |
| [`components/ProfileCard.theme.css`](components/ProfileCard.theme.css) | Only the profile cards (see below). |
| [`disable-effects.css`](disable-effects.css) | **Optional.** Turns off profile frames, profile effects and avatar decorations. Add it next to the theme. |
| [`components/disabled-effects/`](components/disabled-effects) | The three parts of `disable-effects.css`, if you only want one of them. |
| [`OldDiscover/`](OldDiscover) | Plugin for the old Discover search page. |
| [`OldProfileCard/`](OldProfileCard) | Plugin needed by the profile cards (Settings → Profiles page and more). |

Use **either** `main.css` **or** the files in `components/`, not both. `main.css` loads the two files from the internet (jsDelivr). Its links point to the exact newest version, and they are updated with every change, so new fixes show up right away.

### Layout (`components/layout.theme.css`)
- **Server header:** the server banner without the glass effect, the server name on the left with a thin arrow on the right (it turns into an X while the menu is open), and the old black server menu with its icons on the right.
- **Category names:** small capital letters, with the arrow first (like `▾ IMPORTANT STUFFS`).
- **Channel list and server list:** the old colors, 48px round server icons (a rounded square on hover), open folders that fit all their servers, green Add Server and Discover buttons, the old separators, a fixed channel list width.
- **Your bar at the bottom:** flat, only under the channel list, your username under your name, the small mic and sound arrows only on hover.
- **Discover page:** the old picture with the search box inside it (on both **Servers** and **Apps**), the categories in the left menu with icons, small server cards, and the old server search results page (from the OldDiscover plugin). App search results use Discord's own page.

### Profile cards (`components/ProfileCard.theme.css`)
- **Small card** (click someone in the member list): the old card with the banner, the picture with its ring, the badges in a small box under the banner, the status under the name, **BIO**, roles, and the message box. Profile frames show around the card. With Nitro profile colors you get the tall banner and the colored edge, like before. All-black profiles stay fully black.
- **Big profile:** the old 600px window with the tall banner, the old **User Info** tab, Board and Activity that fit inside the window, **Add Friend** without the icon, and **Message** in the **⋯** menu. Very long Wishlists and Boards (thousands of items) stay smooth.
- **Badges:** the box fits 1, 2 or many badges, and Discord's own tooltips show when you point at a badge.
- **Status emoji:** big when your status is only an emoji, and its name shows when you point at it.
- **Someone else's status:** click it for a small menu: **Copy Emoji**, **Copy Text**, and (for friends) **React** and **Reply**, which send them a DM. Nothing is sent unless you choose it. You can also select the text with the mouse.
- **Profile next to a DM:** the status is a line under the name there too.
- **Private profiles:** the "Private Profile" bar sits at the top and the banner grows under it, so the bar never covers the picture, badges or buttons.
- **Your own card:** only a small menu when you click your picture at the bottom (also in Discord's newer account menu: your name and badges are hidden, and **Edit Profile** looks like the other lines). **Edit Profile** opens **Settings → Profiles**, and with the plugin your status is a line in the menu.

### Disable effects (`disable-effects.css`, optional)
Add it next to the theme to turn off Discord's extra decorations. Each one also has its own file:

| File | Turns off |
| --- | --- |
| [`profile-frame.css`](components/disabled-effects/profile-frame.css) | Profile frames (cat ears, a tail... around the whole card). |
| [`profile-effect.css`](components/disabled-effects/profile-effect.css) | Profile effects (falling petals, sparkles... over the card). |
| [`avatar-decoration.css`](components/disabled-effects/avatar-decoration.css) | Avatar decorations (the picture around a profile picture) in profiles, chat, lists and calls. |

Only you see the difference. The "Change..." windows and the Settings preview still show them, so you can still choose one.

### Settings → Profiles (`OldProfileCard` plugin)
- The old **Profiles** page with a **User Profile** / **Server Profiles** tab and a live **preview card**.
- Change your display name, pronouns, **Bio**, avatar (with the old **EDIT MEDIA** crop window), banner, and **Profile Theme** colors (the old color picker with suggested colors from your avatar).
- Avatar decoration, nameplate, profile effect, **profile frame** and display name style open Discord's own pickers. What you pick shows in the preview first, and the **"Careful — you have unsaved changes!"** bar lets you **Save Changes** or **Reset**.

---

## Install

### What you need
- Vencord built from source (plugins need it, see step 2)
- [Git](https://git-scm.com/downloads), [Node.js](https://nodejs.org) (LTS) and pnpm (`npm install -g pnpm`)

### 1. The theme
Pick **one** way:

**A. Online theme link (updates by itself)**
1. Open **User Settings → Vencord → Themes → Online Themes**.
2. Paste this link and save:
   ```
   https://raw.githubusercontent.com/badrHello/OldDiscordTheme/main/main.css
   ```
   **Discord in the browser (Brave, Chrome...):** use this link instead, the browser does not load theme files from the link above:
   ```
   https://cdn.jsdelivr.net/gh/badrHello/OldDiscordTheme@main/main.css
   ```
   **No frames, effects or avatar decorations?** Add this link too, on its own line:
   ```
   https://cdn.jsdelivr.net/gh/badrHello/OldDiscordTheme@main/disable-effects.css
   ```
   Want only one part? Use one of these links instead:
   ```
   https://raw.githubusercontent.com/badrHello/OldDiscordTheme/main/components/layout.theme.css
   https://raw.githubusercontent.com/badrHello/OldDiscordTheme/main/components/ProfileCard.theme.css
   ```

**B. Theme file**
1. Download [`main.css`](main.css) (open the file, then the download button).
2. Open **User Settings → Vencord → Themes → Open Themes Folder** and put the file there (browser: **Upload Theme**).
3. Click **Load missing Themes** (or restart Discord) and turn **OldDiscordTheme** on.

   `main.css` needs the internet (it loads the two files in `components/`). To use the theme offline, put the two files from `components/` in the themes folder instead.

### 2. The plugins

**Easy way (browser):** download the ready extension from [Releases](https://github.com/badrHello/OldDiscordTheme/releases/latest). It is Vencord with both plugins already built in. Unzip it, open `chrome://extensions` (Brave: `brave://extensions`), turn on **Developer mode**, click **Load unpacked** and choose the unzipped folder. Then turn on **OldDiscover** and **OldProfileCard** in **User Settings → Vencord → Plugins**. The release page has the Firefox steps too.

**Build it yourself (desktop app, or the newest code):**
The theme uses two plugins: **OldDiscover** (the old Discover search page) and **OldProfileCard** (Settings → Profiles and the profile cards). Vencord only loads extra plugins when you build it yourself:

1. Get Vencord and install its packages:
   ```
   git clone https://github.com/Vendicated/Vencord
   cd Vencord
   pnpm install --frozen-lockfile
   ```
2. Create the folder `src/userplugins` inside Vencord (if it is not there).
3. Copy the **`OldDiscover`** and **`OldProfileCard`** folders from this repository into it:
   ```
   Vencord/src/userplugins/OldDiscover/index.tsx
   Vencord/src/userplugins/OldDiscover/style.css
   Vencord/src/userplugins/OldProfileCard/index.tsx
   Vencord/src/userplugins/OldProfileCard/style.css
   Vencord/src/userplugins/OldProfileCard/pencil.ts
   Vencord/src/userplugins/OldProfileCard/shopArt.ts
   ```
4. Build:
   - **Desktop app:** `pnpm build` then `pnpm inject`, choose your Discord, and fully restart Discord.
   - **Browser (Chrome / Edge / Brave):** `pnpm buildWeb`, then open `chrome://extensions`, turn on **Developer mode**, remove the store version of Vencord, and **Load unpacked** the `dist/chromium-unpacked` folder.
5. Open **User Settings → Vencord → Plugins** and turn on **OldDiscover** and **OldProfileCard**.

When you update Vencord later (`git pull`), or copy a newer version of the plugins, build again. The plugin folders stay in `src/userplugins`. In the browser, press the reload button on Vencord in `chrome://extensions` (Brave: `brave://extensions`) after each build, then reload Discord.

---

## What's new (version 2.2.1)
- **Settings → Profiles preview:** your display name style now moves and has the right colours, the same as on your real profile.

## Version 2.2
- **Status:** clicking someone's status no longer opens the emoji picker that sends them a DM. You get a small menu to copy the emoji or the text, and React / Reply are clearly marked.
- **Profile next to a DM:** no more empty grey pill on the banner; the status is under the name.
- **Settings → Profiles:** new **Change Frame** button, the frame shows in the preview, and the status emoji is Discord's own (not the Windows one).
- **Profile frames are back:** they show in full on the small card and the big profile. To hide them, add `disable-effects.css`.
- **New `disable-effects.css`:** frames, effects and avatar decorations off, all together or one by one.

## Version 2.1
- **Server list:** the last servers in an open folder no longer get cut off.
- **Discover → Apps:** the search box sits inside the picture, like on Servers, and says "Search apps".
- **Big profile:** profiles with huge Wishlists or Boards open and scroll much more smoothly.
- **Private profiles:** the "Private Profile" bar no longer covers the profile picture.
- **Your account menu:** works with Discord's newer menu (no name and badges on top, Edit Profile as a normal line, one status line).

## Version 2.0
- The theme is now split in two: **`components/layout.theme.css`** and **`components/ProfileCard.theme.css`**, and **`main.css`** loads both.
- The layout file only keeps the server header, category names, server list, channel list, your bar and Discover. The other restyles (settings, friends, calls, quick switcher...) were removed.
- New **OldProfileCard** plugin and profile cards (see above).
- The Discover search page is now its own plugin, **OldDiscover**. The old **OldAccountCard** plugin was removed: turn it off and delete it from `src/userplugins` if you still have it.

---

## Problems?
- **Nothing changed:** make sure the theme is on, and that only one copy of it is on (not `main.css` and the `components/` files together).
- **Settings → Profiles looks like new Discord / no preview card:** the OldProfileCard plugin is not installed or not turned on.
- **Discover search page looks new:** the OldDiscover plugin is not installed or not turned on.
- **Some parts look new again:** Discord changes its class names from time to time. Open an issue with a screenshot.

## License
Theme: free to use and change. Plugins: GPL-3.0-or-later (same as Vencord).
