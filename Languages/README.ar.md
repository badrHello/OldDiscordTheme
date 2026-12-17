<div dir="rtl">

# OldDiscordTheme

[English](../README.md) | **العربية**

ثيم لـ [Vencord](https://vencord.dev) يرجّع شكل ديسكورد القديم: التصميم القديم وبطاقات الملف الشخصي القديمة.
لا يحذف الثيم أي ميزة جديدة من ديسكورد، فقط يغيّر شكلها.

---

## محتويات المشروع

| الملف | ما هو |
| --- | --- |
| [`main.css`](../main.css) | **الثيم كامل.** يحمّل الملفين الموجودين في مجلد `components/` باستخدام `@import`. استخدمه إذا لم تكن متأكدًا. |
| [`components/layout.theme.css`](../components/layout.theme.css) | التصميم فقط (انظر بالأسفل). |
| [`components/ProfileCard.theme.css`](../components/ProfileCard.theme.css) | بطاقات الملف الشخصي فقط (انظر بالأسفل). |
| [`components/disabled-effects/profile-frame.css`](../components/disabled-effects/profile-frame.css) | يخفي إطارات البروفايل (الزينة المرسومة حول البطاقة كاملة) في كل البروفايلات. |
| [`OldDiscover/`](../OldDiscover) | بلوقن صفحة بحث Discover القديمة. |
| [`OldProfileCard/`](../OldProfileCard) | بلوقن تحتاجه بطاقات الملف الشخصي (صفحة الإعدادات ← Profiles وغيرها). |

استخدم **إما** `main.css` **أو** ملفات مجلد `components/`، وليس الاثنين معًا. `main.css` يحمّل الملفين من الإنترنت (jsDelivr). روابطه تشير إلى آخر نسخة بالضبط وتتحدث مع كل تعديل، فتظهر الإصلاحات الجديدة مباشرة.

### التصميم (`components/layout.theme.css`)
- **رأس السيرفر:** صورة السيرفر بدون التأثير الزجاجي، واسم السيرفر على اليسار مع سهم رفيع على اليمين (يتحول إلى X عندما تكون القائمة مفتوحة)، وقائمة السيرفر السوداء القديمة مع الأيقونات على اليمين.
- **أسماء الأقسام:** بحروف كبيرة صغيرة الحجم، والسهم قبل الاسم (مثل `▾ IMPORTANT STUFFS`).
- **قائمة القنوات وقائمة السيرفرات:** الألوان القديمة، وأيقونات السيرفرات دائرية بحجم 48px (مربع بحواف دائرية عند المرور عليها)، والمجلدات المفتوحة تتسع لكل سيرفراتها، وزرا إضافة سيرفر و Discover باللون الأخضر، والفواصل القديمة، وعرض ثابت لقائمة القنوات.
- **شريطك في الأسفل:** مسطح، تحت قائمة القنوات فقط، واسم المستخدم تحت اسمك، والأسهم الصغيرة للمايك والصوت تظهر فقط عند المرور عليها.
- **صفحة Discover:** الصورة القديمة مع مربع البحث داخلها (في **Servers** و **Apps**)، والأقسام في القائمة اليسرى مع أيقوناتها، وبطاقات سيرفرات صغيرة، وصفحة نتائج بحث السيرفرات القديمة (من بلوقن OldDiscover). نتائج بحث التطبيقات تستخدم صفحة ديسكورد الأصلية.

### بطاقات الملف الشخصي (`components/ProfileCard.theme.css`)
- **البطاقة الصغيرة** (عند الضغط على شخص في قائمة الأعضاء): البطاقة القديمة مع البنر، والصورة مع الحلقة حولها، والشارات في مربع صغير تحت البنر، والحالة تحت الاسم، و**BIO**، والرتب، ومربع الرسالة. مع ألوان النيترو يصير البنر طويلًا مع الإطار الملوّن مثل قبل. والبروفايل الأسود بالكامل يبقى أسود بالكامل.
- **البروفايل الكبير:** النافذة القديمة بعرض 600px مع البنر الطويل، وتبويب **User Info** القديم، و Board و Activity داخل النافذة، وزر **Add Friend** بدون أيقونة، و**Message** في قائمة **⋯**. قوائم Wishlist و Board الطويلة جدًا (آلاف العناصر) تبقى سلسة.
- **الشارات:** المربع يناسب شارة واحدة أو اثنتين أو أكثر، وتظهر نوافذ ديسكورد الأصلية عند وضع الماوس على الشارة.
- **إيموجي الحالة:** كبير إذا كانت الحالة إيموجي فقط، ويظهر اسمه عند وضع الماوس عليه.
- **الحسابات الخاصة (Private Profile):** شريط "Private Profile" في الأعلى والبنر يطول تحته، فلا يغطي الشريط الصورة أو الشارات أو الأزرار.
- **بطاقتك أنت:** قائمة صغيرة فقط عند الضغط على صورتك في الأسفل (حتى في قائمة الحساب الجديدة من ديسكورد: اسمك وشاراتك مخفية، و**Edit Profile** يظهر مثل باقي الأسطر). **Edit Profile** يفتح **الإعدادات ← Profiles**، ومع البلوقن تظهر حالتك كسطر في القائمة.

### بدون إطارات البروفايل (`components/disabled-effects/profile-frame.css`)
- إطارات البروفايل (مثل آذان القطة أو الذيل حول البطاقة كاملة) مخفية في كل البروفايلات: البطاقة الصغيرة، ونافذة البروفايل الكبيرة، واللوحة الجانبية، بدون أي مسافة زائدة حول البطاقة.
- نافذة اختيار "Change Profile Frame" ما زالت تعرضها، فتقدر تختار إطارًا.
- `main.css` يشغّل هذا الملف. تريد رؤية الإطارات؟ استخدم ملفات `components/` بدل `main.css` ولا تضف هذا الملف.

### الإعدادات ← Profiles (بلوقن `OldProfileCard`)
- صفحة **Profiles** القديمة مع تبويبي **User Profile** / **Server Profiles** و**بطاقة معاينة** مباشرة.
- تغيير الاسم الظاهر، والضمائر، و**Bio**، والصورة (مع نافذة القص القديمة **EDIT MEDIA**)، والبنر، وألوان **Profile Theme** (أداة الألوان القديمة مع ألوان مقترحة من صورتك).
- زينة الصورة، والـ Nameplate، وتأثير البروفايل، وشكل الاسم تفتح نوافذ ديسكورد الأصلية. ما تختاره يظهر في المعاينة أولًا، وشريط **"Careful — you have unsaved changes!"** يتيح لك **Save Changes** أو **Reset**.

---

## التثبيت

### ما تحتاجه
- Vencord مبني من المصدر (البلوقنات تحتاجه، انظر الخطوة 2)
- [Git](https://git-scm.com/downloads) و [Node.js](https://nodejs.org) (نسخة LTS) و pnpm (`npm install -g pnpm`)

### 1. الثيم
اختر **طريقة واحدة**:

**أ. رابط الثيم أونلاين (يتحدث تلقائيًا)**
1. افتح **User Settings ← Vencord ← Themes ← Online Themes**.
2. الصق هذا الرابط واحفظ:
   ```
   https://raw.githubusercontent.com/badrHello/OldDiscordTheme/main/main.css
   ```
   **ديسكورد في المتصفح (Brave، Chrome...):** استخدم هذا الرابط بدلًا منه، لأن المتصفح لا يحمّل ملفات الثيم من الرابط الذي بالأعلى:
   ```
   https://cdn.jsdelivr.net/gh/badrHello/OldDiscordTheme@main/main.css
   ```
   تريد جزءًا واحدًا فقط؟ استخدم أحد هذين الرابطين بدلًا منه:
   ```
   https://raw.githubusercontent.com/badrHello/OldDiscordTheme/main/components/layout.theme.css
   https://raw.githubusercontent.com/badrHello/OldDiscordTheme/main/components/ProfileCard.theme.css
   ```

**ب. ملف الثيم**
1. حمّل [`main.css`](../main.css) (افتح الملف ثم زر التحميل).
2. افتح **User Settings ← Vencord ← Themes ← Open Themes Folder** وضع الملف هناك (في المتصفح: **Upload Theme**).
3. اضغط **Load missing Themes** (أو أعد تشغيل ديسكورد) وشغّل **OldDiscordTheme**.

   `main.css` يحتاج إنترنت لأنه يحمّل ملفي مجلد `components/`. لاستخدام الثيم بدون إنترنت، ضع ملفي `components/` في مجلد الثيمات بدلًا منه.

### 2. البلوقنات

**الطريقة السهلة (المتصفح):** حمّل الإضافة الجاهزة من [Releases](https://github.com/badrHello/OldDiscordTheme/releases/latest). هي Vencord مع البلوقنين جاهزين بداخلها. فك الضغط، وافتح `chrome://extensions` (في Brave: `brave://extensions`)، وشغّل **Developer mode**، واضغط **Load unpacked** واختر المجلد. بعدها شغّل **OldDiscover** و **OldProfileCard** من **User Settings ← Vencord ← Plugins**. خطوات Firefox موجودة في صفحة الإصدار.

**ابنه بنفسك (برنامج الكمبيوتر، أو أحدث كود):**
الثيم يستخدم بلوقنين: **OldDiscover** (صفحة بحث Discover القديمة) و **OldProfileCard** (الإعدادات ← Profiles وبطاقات الملف الشخصي). Vencord لا يشغّل البلوقنات الإضافية إلا إذا بنيته بنفسك:

1. حمّل Vencord وثبّت حزمه:
   ```
   git clone https://github.com/Vendicated/Vencord
   cd Vencord
   pnpm install --frozen-lockfile
   ```
2. أنشئ مجلد `src/userplugins` داخل Vencord (إذا لم يكن موجودًا).
3. انسخ مجلدي **`OldDiscover`** و **`OldProfileCard`** من هذا المشروع إليه:
   ```
   Vencord/src/userplugins/OldDiscover/index.tsx
   Vencord/src/userplugins/OldDiscover/style.css
   Vencord/src/userplugins/OldProfileCard/index.tsx
   Vencord/src/userplugins/OldProfileCard/style.css
   Vencord/src/userplugins/OldProfileCard/pencil.ts
   Vencord/src/userplugins/OldProfileCard/shopArt.ts
   ```
4. ابنِ Vencord:
   - **برنامج الكمبيوتر:** `pnpm build` ثم `pnpm inject`، واختر ديسكورد، ثم أعد تشغيل ديسكورد بالكامل.
   - **المتصفح (Chrome / Edge / Brave):** `pnpm buildWeb`، ثم افتح `chrome://extensions`، وشغّل **Developer mode**، واحذف نسخة Vencord من المتجر، ثم **Load unpacked** واختر مجلد `dist/chromium-unpacked`.
5. افتح **User Settings ← Vencord ← Plugins** وشغّل **OldDiscover** و **OldProfileCard**.

عندما تحدّث Vencord لاحقًا (`git pull`) أو تنسخ نسخة أحدث من البلوقنات، ابنِه مرة ثانية. مجلدات البلوقنات تبقى في `src/userplugins`. في المتصفح، اضغط زر إعادة التحميل على Vencord في `chrome://extensions` (في Brave: `brave://extensions`) بعد كل بناء، ثم حدّث ديسكورد.

---

## الجديد (النسخة 2.1)
- **قائمة السيرفرات:** آخر السيرفرات في المجلد المفتوح ما عادت تنقص.
- **Discover ← Apps:** مربع البحث داخل الصورة مثل Servers، ومكتوب فيه "Search apps".
- **البروفايل الكبير:** البروفايلات التي فيها Wishlist أو Board ضخمة تفتح وتتمرر بسلاسة أكثر بكثير.
- **الحسابات الخاصة:** شريط "Private Profile" ما عاد يغطي صورة البروفايل.
- **قائمة حسابك:** تعمل مع قائمة ديسكورد الجديدة (بدون الاسم والشارات في الأعلى، و Edit Profile سطر عادي، وسطر حالة واحد).

## النسخة 2.0
- الثيم صار ملفين في مجلد `components/`: **`layout.theme.css`** و **`ProfileCard.theme.css`**، و **`main.css`** يحمّل الاثنين.
- ملف التصميم يحتوي فقط على رأس السيرفر، وأسماء الأقسام، وقائمة السيرفرات، وقائمة القنوات، وشريطك في الأسفل، و Discover. باقي التعديلات (الإعدادات، الأصدقاء، المكالمات، البحث السريع...) حُذفت.
- بلوقن جديد **OldProfileCard** وبطاقات الملف الشخصي (انظر بالأعلى).
- صفحة بحث Discover صارت بلوقن مستقل اسمه **OldDiscover**، وتم حذف بلوقن **OldAccountCard** القديم: أطفئه واحذفه من `src/userplugins` إذا كان عندك.

---

## مشاكل؟
- **لم يتغير شيء:** تأكد أن الثيم شغّال، وأن نسخة واحدة فقط منه شغّالة (ليس `main.css` وملفات `components/` معًا).
- **صفحة الإعدادات ← Profiles بالشكل الجديد / لا توجد بطاقة معاينة:** بلوقن OldProfileCard غير مثبت أو غير شغّال.
- **صفحة بحث Discover بالشكل الجديد:** بلوقن OldDiscover غير مثبت أو غير شغّال.
- **بعض الأجزاء رجعت بالشكل الجديد:** ديسكورد يغيّر أسماء الكلاسات أحيانًا. افتح Issue مع صورة.

## الرخصة
الثيم: حر الاستخدام والتعديل. البلوقنات: GPL-3.0-or-later (مثل Vencord).

</div>
