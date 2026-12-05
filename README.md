# OldDiscord 2021

**English** | [العربية](Languages/README.ar.md)

A [Vencord](https://vencord.dev) theme that makes the new Discord look like Discord in 2021.

> **Important:** this project has **two parts: the theme and the OldAccountCard plugin. You need both.** Without the plugin, parts of the theme will not work (for example the My Account card will look empty and the old badges, picture and avatar menu will be missing).

**What it changes**
- Server list: 48px round icons, green Add / Discover buttons, old separators
- Channel list, server banner, server menu (old black menu)
- User settings and server settings: old layout and order, old colors
- My Account card, Subscriptions page with the old Nitro section, old Select Plan window
- Profiles: old badge position, About Me
- Discover page: old picture, search box inside it, categories in the left menu with icons, small cards
- Old search results page ("N communities for ...", category chips, server list) — from the plugin
- Top of the window: no new title bar in the browser (thin old bar in the desktop app), Inbox and Help in the channel header, the old Home logo always (light and dark)
- Channel settings: old Overview, Permissions (synced box, Sync Now, Roles/Members, the "ADD: Role/Member" box with ROLES and MEMBERS), Invites (old "No invites yet" picture) and Integrations (old picture at the bottom)
- Avatar crop window: the old "EDIT MEDIA" window (no rotate or Reset buttons)
- Friends page: old header and tabs (all the same size), old red number on Pending, green Add Friend, the old Add Friend box (the request note gets the same old box), old small search box, old Online / All / Pending / Blocked lists, and the old Wumpus pictures when a list is empty. "Other Places to Make Friends" is hidden
- Old "New Group DM" icon, and the old small "SELECT FRIENDS" box under it
- Quick switcher (Ctrl+K): the old window with the big grey search field, the white arrows and "Search for servers, channels or DMs"

Nothing is deleted from Discord: new features stay, they are just restyled.

---

## Requirements

- Vencord built from source (needed for the plugin, see step 2)
- [Git](https://git-scm.com/downloads)
- [Node.js](https://nodejs.org) (LTS)
- pnpm: `npm install -g pnpm`

Install **both** steps below: first the theme, then the plugin.

---

## 1. Install the theme

### Option A: theme file (recommended)
1. Download [`OldDiscordTheme.theme.css`](OldDiscordTheme.theme.css) (click the file, then the download button).
2. In Discord open **User Settings → Vencord → Themes**.
3. Click **Open Themes Folder** and put the file there.
   - Browser version: click **Upload Theme** and choose the file.
4. Go back to **Themes**, click **Load missing Themes** (or restart Discord), and turn **OldDiscord 2021** on.

### Option B: online theme link
1. Open **User Settings → Vencord → Themes → Online Themes**.
2. Paste this link and save:
   ```
   https://raw.githubusercontent.com/badrHello/OldDiscordTheme/main/OldDiscordTheme.theme.css
   ```
   The theme updates by itself when this repository changes.

### Option C: QuickCSS
Open **Vencord → Themes → Edit QuickCSS**, paste the whole content of `OldDiscordTheme.theme.css`, and save.

> Tip: use **only one** of these options, not two at the same time.

---

## 2. Install the plugin (required)

The theme needs the plugin **OldAccountCard** to work fully. It adds the old header at the top of **Settings → My Account**: your picture (click it to change it), your name, your old-style badges (HypeSquad, Early Supporter, Nitro, Boost...) with a black tooltip, and a **⋯** menu with **Change Avatar / Delete Avatar**. It also:
- opens the old **EDIT MEDIA** window when you change your picture from that card, so you can move and zoom it before it is saved (GIFs are uploaded as they are, to keep the animation)
- keeps the Discover categories in the left menu on the search page and shows the old Discover search results page
- colors the role names in the **ADD: Role/Member** list in channel permissions, like before
- brings back the Online, All and Pending tabs on the Friends page when Discord hides them (when you have no friends yet), each with its old Wumpus picture. They go away by themselves once Discord shows its own tabs

Vencord only loads extra plugins when you build it yourself, so this part needs a few commands (see Requirements above). The normal Vencord installer or the store extension **cannot** load this plugin.

### Steps
1. Get the Vencord source and install its packages:
   ```
   git clone https://github.com/Vendicated/Vencord
   cd Vencord
   pnpm install --frozen-lockfile
   ```
2. Create the folder `src/userplugins` inside Vencord (if it does not exist).
3. Copy the **`OldAccountCard`** folder from this repository into `src/userplugins`, so you have:
   ```
   Vencord/src/userplugins/OldAccountCard/index.tsx
   Vencord/src/userplugins/OldAccountCard/style.css
   ```
4. Build Vencord:
   - **Desktop app:**
     ```
     pnpm build
     pnpm inject
     ```
     Choose your Discord install when asked, then fully restart Discord.
   - **Browser (Chrome / Edge / Brave):**
     ```
     pnpm buildWeb
     ```
     Then open `chrome://extensions`, turn on **Developer mode**, remove the store version of Vencord if you have it, and **Load unpacked** the `dist/chromium-unpacked` folder (or install `dist/extension-chrome.zip`).
5. In Discord open **User Settings → Vencord → Plugins**, search **OldAccountCard** and turn it on.
6. Make sure the theme from step 1 is also turned on. Now everything works.

When you update Vencord later (`git pull`), run the build step again; the plugin folder stays in `src/userplugins`.

---

## Problems?
- **Nothing changed:** make sure the theme is turned on and that you don't have another theme fighting with it.
- **My Account card looks empty / no badges or picture:** the OldAccountCard plugin is not installed or not turned on. Do step 2 again.
- **Some parts look new again:** Discord changes its class names from time to time. Open an issue with a screenshot.
- **Category icons missing in Discover:** the icons are matched by the English names, so they only show when Discord is in English.

## License
Theme: free to use and change. Plugin: GPL-3.0-or-later (same as Vencord).
