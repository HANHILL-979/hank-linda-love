# HloveL · 双人私密空间（hank-linda-love）

为两个人打造的轻量级私密移动端 Web App（PWA），包含朋友圈、私聊、心情日历、恋爱清单、心动盲盒、默契挑战、情绪星云、戳一戳等功能。Vue 3 + Vant 4 + Supabase + Cloudflare Workers Static Assets，零成本，目标是仅授权的两人可访问。此修复分支需要完成 [安全迁移](SECURITY-SETUP.md) 才会保护线上数据库。

## 1. 项目速览（对齐用）

| 项目 | 值 |
| --- | --- |
| 线上地址 | https://hank-linda-love.hankhills979.workers.dev/ |
| GitHub 仓库 | https://github.com/HANHILL-979/hank-linda-love （分支 `main`） |
| 当前 Supabase | `https://blrmumwafirwbkhywmew.supabase.co`（项目名 `hank-linda`） |
| 旧 Supabase | `https://lzmnrbbprvjkaluiyrlm.supabase.co`（已弃用，勿再写入） |
| 网页 / PWA 名称 | `HloveL`（`index.html`、`public/manifest.json`） |
| 身份编号 | `user_a` = **linda**（女主角，头像 `/static/photo1.jpg`）；`user_b` = **hank**（男主角，头像 `/static/photo8.jpg`） |
| 页面风格 | **我的页（MinePage）与朋友圈主页（MomentCircle）男女统一为 linda 同款治愈系布局**，仅名字、头像、主角标签、对方昵称、戳一戳次数按身份区分 |
| 命名规范 | 全项目统一 `hank` / `linda`；旧姓名保留为历史数据显示别名；不再允许 URL 选择身份 |
| 底部导航 | iPadOS 悬浮 Dock（`src/App.vue` 的 `.app-tabbar`，`position:absolute; left/right:12px; bottom:max(12px, safe-area)`）；进入「秘密基地」时 Dock 平滑收起、输入栏贴底 |
| PWA 图标 | iMessage 风格绿色对话气泡：`icon-192.png` / `icon-512.png` / `icon-maskable-512.png` / `apple-touch-icon.png`，`theme_color #10b84a` |
| 数据规模 / 额度 | 约 584 条、230KB；Cloudflare 静态请求免费，Supabase Free（0.5GB）用量约 0.05%、Spend cap 已开、账单 $0.00 |

> 主题状态（`src/theme.js`）仍保留并与身份联动，用于首页主题选择卡片及 App 外壳 / 底部标签栏样式；但两个主要页面的内容区已统一为同一套治愈系样式。

**当前 UI 形态速记**（截至提交 `2ebe8ef`，详见第 12 节迭代记录）：

- **朋友圈**：整页单层毛玻璃 `.page-glass`（深色 tint + blur 28px + 顶部渐变 scrim），头部「发动态」天蓝胶囊、右下 56px 天蓝圆按钮 + iOS 撰写 SVG；列表底部 106px 留白避让 Dock。
- **秘密基地**：iMessage 风格、男女统一 `theme-female`、**不做任何毛玻璃/模糊**，背景 `/static/photo-birthday.jpg`；自己气泡为天蓝渐变 `linear-gradient(160deg,#5cc4fa,#2f9fe9)` + 深字，对方为灰气泡；输入栏 `.im-footer` 贴底，顶栏左侧「‹ 朋友圈」返回。
- **我的页**：男女统一治愈系布局，徽章「甜度 99%」/「最美宝宝」，分组菜单「宝宝专属」，底部留白 104px。
- **心动盲盒**：Stride One 风格整屏换色 + 3D 图片卡旋转下落进 `THE LITTLE SHOP` 落点槽，16 个奖品各配一张 Unsplash 图，支持左右滑/拖拽/箭头/键盘/分类切换，右上角 X 退出。
- **情绪星云**：40 条短句 + 24 条长情话（昵称 小瓷/宝宝/linda/宝贝/小猪），`love_v3` 版本标记一次性覆盖旧本地文案。

---

## 2. 本地开发

```bash
npm install     # 安装依赖
npm run dev     # 开发服务器，热更新，默认 http://localhost:5173
npm run build   # 生产构建，输出到 dist/（上线前必跑）
npm run preview -- --port 4173 --strictPort   # 本地预览打包产物
```

双端身份测试：先按 [SECURITY-SETUP.md](SECURITY-SETUP.md) 在隔离的测试项目中创建两个 Auth 账号、绑定对应的 `user_a` / `user_b`，然后通过邮箱密码分别登录。旧 `?user=linda` / `?user=hank` 链接不会再自动登录。点击「我的」个人卡片可退出并更换账号。

本地开发请使用测试 Supabase 项目并同时设置 `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY`（只使用项目公钥，绝不用 service role key）。不要拿真实数据测试权限。

---

## 3. 日常工作流程（改代码 → 上线）

```
修改 src/ 或 public/ 文件
   ↓
npm run build                 # 本地确认构建通过
   ↓
git add . && git commit -m "说明" && git push origin main
   ↓
Cloudflare 收到 GitHub push 自动构建（约 30~40 秒）
   ↓
验证线上 bundle 与文案 → 手机/浏览器刷新查看
```

示例命令（在项目根目录执行）：

```bash
git status --short
git add src/components/MinePage.vue
git commit -m "update profile copy"
git push origin main
```

**验证是否真的上线**（不要只靠肉眼判断，缓存容易骗人）：

```bash
# 查看线上当前 index.html 引用的 JS 文件名
curl -s "https://hank-linda-love.hankhills979.workers.dev/?t=$(date +%s)" | grep -o 'assets/index-[^"]*\.js'
# 检查新文案是否已经进入线上包
curl -s "https://hank-linda-love.hankhills979.workers.dev/assets/<上面的文件名>.js" | grep -o "新文案"
```

手机端若还是旧页面：先强制刷新；仍不对则清浏览器 localStorage 或换无痕窗口（第 7 节的缓存键可能是旧数据）。

### 3.1 Cloudflare 自动部署的前置条件（换账号/重建时必查）

1. **Vite ≥ 6.0.0**（当前 `6.4.6`，`@vitejs/plugin-vue@5.2.4` 兼容）。Wrangler 4.x 会自动检查，低于 6 会部署失败。
2. `wrangler.jsonc` 已声明静态资源目录 `./dist` 与 SPA 回退：
   ```jsonc
   { "name": "hank-linda-love", "assets": { "directory": "./dist", "not_found_handling": "single-page-application" } }
   ```
3. GitHub 上的 **Cloudflare Workers and Pages** App 必须授权 `HANHILL-979/hank-linda-love` 仓库；若只授权了别的仓库，push 不会触发构建，Cloudflare 会报「This project is disconnected from your Git account」。授权路径：GitHub → Settings → Applications → Cloudflare Workers and Pages → 勾选仓库 → Save。
4. Cloudflare Dashboard → Workers & Pages → `hank-linda-love` → Settings → Build：连接 `HANHILL-979/hank-linda-love`、分支 `main`、构建命令 `npm install && npm run build`、输出目录 `dist`。
5. 首次部署后可用 `npx wrangler@4.177.0 deploy --dry-run` 做本地预检。
6. `netlify.toml` 保留作为备用静态托管配置，当前线上以 Cloudflare 为准。

---

## 4. 图片与素材上传方法

分三种场景，不要混用：

### 4.1 内置静态图（头像、背景、内置朋友圈首条图片）

**操作方式：把图片文件放进 `public/` 或 `public/static/`，在代码里用绝对路径 `/static/文件名` 引用，然后提交推送。**

| 用途 | 文件 | 引用位置 |
| --- | --- | --- |
| linda 头像 | `public/static/photo1.jpg` | `src/identity.js`、`MomentCircle.vue`、`QuizGame.vue` |
| hank 头像 | `public/static/photo8.jpg` | 同上 |
| 内置第一条朋友圈配图 | `public/static/hello-xiaoci.jpg` | `src/components/MomentCircle.vue` 的 `staticList` |
| 秘密基地背景 | `public/static/photo-birthday.jpg` | `ChatRoom.vue` 的 `DEFAULT_BG` |
| 治愈系背景 | `public/female-bg.jpg`、`public/sunset-bg.jpg` | `MinePage.vue` / `MomentCircle.vue` 的 `.theme-female` |
| 功能图标 | `public/static/icon-*.png` | 各组件 |
| PWA 图标（4 张 PNG） | `public/icon-192.png`、`icon-512.png`、`icon-maskable-512.png`、`apple-touch-icon.png` | `public/manifest.json`、`index.html` |
| 盲盒配图（16 张） | `public/static/gacha/*.jpg` | `GachaBox.vue` 的 `prizePool[].img` |

注意事项：
- 文件名只用英文、数字、下划线和短横线，**不要用中文、空格或特殊字符**（否则打包与引用容易出错）。
- 同路径同名文件直接覆盖即可实现「换头像/换图」，无需改代码；改文件名则必须同步改引用。
- 手机拍的图常带 EXIF 旋转且体积大，入库前先转正 + 限宽 1280 + 压缩（quality 80），建议单张 < 300KB。
- **`.gitignore` 的 `/*.png` 只忽略项目根目录的临时截图**，不能写成 `*.png`：那会把 `public/` 下的 PWA 图标全部排除，线上图标请求会返回 SPA fallback 的 `index.html`（975B HTML 而非图片）。这个坑已修过一次（提交 `6a10eb7`）。
- 盲盒配图来自 Unsplash（`w=720&h=900&fit=crop&q=78&fm=jpg`），共约 1.6MB，均为有效 JPEG；临时搜图目录 `searched-images/` 已在 `.gitignore` 中排除。
- 静态资源改动同样需要 `git push` 才会上线；`public/_headers` 给 `/assets/*` 设了一年强缓存，但根目录 `index.html` 是 `must-revalidate`，改完刷新即可拿到新版本。

### 4.2 用户日常上传（发动态、私聊发图、日历配图、清单打卡、自定义聊天壁纸）

**无需手动上传文件到任何后台**：App 内通过 `<input type="file" accept="image/*">` 选图 → `src/utils/image.js` 的 `pickAndCompress()` 用 canvas 压缩成 dataURL → 直接写入 Supabase 对应字段：

| 场景 | 写入位置 |
| --- | --- |
| 朋友圈发动态 | `moments.images`（jsonb 数组） |
| 私聊发图片 | `messages.content`（dataURL 文本，本地缓存用 `[图片]` 占位） |
| 心情日历配图 | `diaries.images`（jsonb 数组） |
| 恋爱清单打卡 | `couple_tasks.image_url`（text） |
| 自定义聊天壁纸 | 仅本机 `localStorage.custom_chat_bg` |

> 当前**未启用 Supabase Storage**，图片以 dataURL 直存数据库，实现简单但会较快占用容量；单图建议控制在 1MB 以内。

### 4.3 批量数据 / 旧库迁移

- 旧 uniCloud 数据库 `gxcworld`（SpaceID `mp-ea22dbc9-9564-4b83-bb53-b61b7a870531`）的 6 张表已导出并合并迁移到新 Supabase。
- 原始 JSONL 备份与脚本在 `.workbuddy/tmp_export/`（`migrate.mjs` 通过环境变量 `SUPA_KEY` 传入 publishable key），**该目录不进 Git**。
- 身份映射：`girl` / `gxc` → `user_a` / `linda`；`boy` / `hqh` → `user_b` / `hank`。
- 已迁移条数：`messages` 110、`diaries` 80、`moments` 34、`couple_tasks` 16、`love_poke` 339；加上后续测试记录，当前约 `111 / 80 / 34 / 16 / 340` 条。
- uniCloud 云存储的旧图片/语音 URL 仍公开可访问，因此保留了原始 URL，未重新上传。

---

## 5. 常用修改位置速查表

| 想改什么 | 改哪个文件 | 具体位置 |
| --- | --- | --- |
| 网页标题 / iOS 主屏名称 | `index.html`、`public/manifest.json` | `HloveL` |
| 主屏图标 / 主题色 | `public/*.png`、`public/manifest.json`、`index.html` | iMessage 绿气泡、`theme_color #10b84a` |
| 男女主头像 | `public/static/photo1.jpg`、`photo8.jpg` | 直接覆盖文件；映射在 `src/identity.js` |
| 「我的」页资料卡、徽章、专属菜单 | `src/components/MinePage.vue` | `roleDesc`、`.badge-row`（甜度 99% / 最美宝宝）、`.menu-group`（宝宝专属） |
| 打开朋友圈/清单/日记时的生日弹层文案 | `src/App.vue`、`src/utils/birthday.js` | `triggerBirthdayEffect` |
| 内置第一条朋友圈文案与图片 | `src/components/MomentCircle.vue` | `staticList` |
| 朋友圈毛玻璃、发布按钮、Dock 留白 | `src/components/MomentCircle.vue` | `.page-glass`、`.publish-btn` / `.fab-btn`、`.moments-list` |
| 默契挑战头像顺序 | `src/components/QuizGame.vue` | 头像数组 |
| 情绪星云情话库 | `src/components/EmotionNebula.vue` | `DEFAULT_MESSAGES`(40) / `DEFAULT_SUBS`(24)、`COPY_VERSION='love_v3'` |
| 心动盲盒奖品 / 分类 / 配图 | `src/components/GachaBox.vue` | `prizePool`(16 项，含 `img` / `cat` / `accent` / `bg`)、`categories` |
| 盲盒 3D 下落动画 / 落点槽 | `src/components/GachaBox.vue` | `@keyframes barTravel`、`.card-travel`、`.shop-slot` |
| 私聊气泡 / 输入栏 / 顶栏返回 | `src/components/ChatRoom.vue` | `.right-bubble`、`.left-bubble`、`.im-footer`、`.top-back` |
| 聊天背景与图片占位回填 | `src/components/ChatRoom.vue` | `DEFAULT_BG`、`rehydratePlaceholders()`、`compressImage(...,720,0.7)` |
| 底部悬浮 Dock / 秘密基地隐藏 Dock | `src/App.vue` | `.app-tabbar`、`.dock-hidden`、`leaveChat()` |
| Auth 登录与身份映射 | `src/AuthGate.vue` / `src/identity.js` | 已验证账号的成员表映射、旧名展示兼容 |
| 主题与身份联动 | `src/theme.js` | `user_gender_v2` |
| Supabase 项目地址与 key | `src/supabase.js` | `SUPABASE_URL` / `SUPABASE_KEY` |
| 换库后清旧缓存 | `src/utils/sync.js` | `MIGRATION_KEY`（当前 `hloveL_sync_version_v3`） |
| CDN 缓存策略 | `public/_headers` | 根路径 `must-revalidate`，`/assets/*` 一年强缓存 |
| 忽略规则（PWA 图标别被忽略） | `.gitignore` | `/*.png` 仅根目录、`searched-images/` |
| Supabase 建表 / 权限 / Realtime | `supabase-setup.sql` | 整段在 SQL Editor 执行 |

---

## 6. Supabase 数据库规范（新库）

### 6.1 初始化 / 换库步骤（SQL Editor 与 Table Editor）

1. 新建 Supabase 项目（当前使用 `hank-linda`，URL `https://blrmumwafirwbkhywmew.supabase.co`）。
2. **SQL Editor**：New query → 整段粘贴根目录 `supabase-setup.sql` → Run。脚本可重复执行，不删除数据，但会替换六张指定表的权限策略。它建立成员映射、开启 RLS、撤销匿名权限、按功能授权两位已绑定成员，并保留消息的 Realtime 发布。请先备份、创建 Auth 账号并按 [安全迁移](SECURITY-SETUP.md) 完成配置；未绑定任何账号时默认拒绝访问。
3. **Table Editor**：可查看表、手工增删改查测试数据（注意 `id` 为自增主键，无需手填；`create_time` 是毫秒时间戳）。
4. **替换前端连接**：在 `src/supabase.js` 同时改 `SUPABASE_URL` 和 `SUPABASE_KEY`（新项目 Settings → API 里的 **publishable key**）。**只改 URL 不改 KEY 会 401，页面看起来像「还连着旧库」**。
5. **清浏览器旧缓存**：把 `src/utils/sync.js` 的 `MIGRATION_KEY` 改一个新值（当前为 `hloveL_sync_version_v3`，换库或切换登录账号时重建缓存），各设备打开时会自动清掉旧库的 localStorage 缓存并做一次全量同步。
6. 提交推送 → 等 Cloudflare 自动部署 → 用浏览器 Network 面板确认请求域名是新库，并检查 5 张表行数。

### 6.2 表结构（5 张表）

**`messages`** —— 私聊消息（已加入 `supabase_realtime`，前端订阅 INSERT 实时事件）

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| id | bigint, PK | identity 自增 | |
| sender | text not null | — | `user_a` / `user_b` |
| content | text not null | `''` | 文本，或图片 dataURL |
| created_at | timestamptz not null | `now()` | 增量同步字段 |

索引：`idx_messages_created_at (created_at)`。

**`diaries`** —— 心情日历

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| id | bigint, PK | identity 自增 | |
| author | text | — | 兼容旧列 |
| writer | text | — | `user_a` / `user_b` |
| mood | text | — | 心情 Emoji |
| content | text | — | 正文 |
| date_str | text | — | `YYYY-MM-DD`，日历定位 |
| images | jsonb | `'[]'::jsonb` | 配图 dataURL 数组 |
| created_at | timestamptz not null | `now()` | 增量同步字段 |

索引：`idx_diaries_date_str (date_str)`。

**`moments`** —— 朋友圈

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| id | bigint, PK | identity 自增 | |
| content | text not null | `''` | 正文 |
| images | jsonb not null | `'[]'::jsonb` | 图片 dataURL 数组 |
| sender | text not null | — | `user_a` / `user_b` |
| nickname | text not null | `''` | 展示昵称 |
| avatar | text not null | `''` | 头像路径或 URL |
| likes | jsonb not null | `'[]'::jsonb` | 点赞人昵称数组 |
| comments | jsonb not null | `'[]'::jsonb` | `[{nickname, content}]` |
| create_time | bigint not null | — | **毫秒时间戳**，增量同步字段 |

索引：`idx_moments_create_time (create_time desc)`。

**`couple_tasks`** —— 恋爱清单打卡

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| id | bigint, PK | identity 自增 | |
| task_id | int not null | — | 任务索引 0~99 |
| title | text not null | `''` | 任务标题 |
| image_url | text not null | `''` | 打卡照片 dataURL / 旧 URL |
| create_time | bigint not null | — | 毫秒时间戳，增量同步字段 |
| writer | text not null | `'unknown'` | `user_a` / `user_b` |

索引：`idx_couple_tasks_task_id (task_id)`。

**`love_poke`** —— 戳一戳

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| id | bigint, PK | identity 自增 | |
| sender | text not null | — | `user_a` / `user_b` |
| create_time | bigint not null | — | 毫秒时间戳 |
| is_read | boolean not null | `false` | 接收方轮询未读并置为 true |

索引：`idx_love_poke_unread (sender, is_read)`。

### 6.3 权限、身份与时间字段约定

- **RLS 已在本分支开启**：无匿名授权，且只有 `couple_members` 表由管理员绑定的两个 Auth UUID 可访问现有成员共享数据。前端身份由服务器映射决定，不相信 URL/localStorage。只有执行迁移并部署对应前端后，线上才受保护。
- **身份统一**：`user_a`/`linda` 为女生，`user_b`/`hank` 为男生；数据库历史数据里的 `girl`/`gxc` 与 `boy`/`hqh` 已在迁移时归一化，前端 `nameOf()` 兼容旧值。
- **时间字段两种**：`messages` / `diaries` 用 `created_at`（timestamptz），`moments` / `couple_tasks` / `love_poke` 用 `create_time`（毫秒 bigint）。增量拉取分别使用 `.gt('created_at', iso)` 与 `.gt('create_time', ms)`，勿混用。
- **凭证**：publishable key 在 `src/supabase.js` 中，可安全暴露在前端；Service Role key **绝不写入前端或 Git**。

---

## 7. 浏览器缓存与增量同步

目标：首次全量拉取并缓存，之后只拉新增数据，避免每次打开都拉全库。入口 `src/AuthGate.vue` 在 Auth 与成员权限校验后，才按已验证账号恢复云端缓存；退出账号时清除云端缓存。

| localStorage 键 | 所属页面 | 缓存内容 | 增量条件 |
| --- | --- | --- | --- |
| `chat_history_cache` | ChatRoom | 最近消息（图片以 `[图片]` 占位） | `.gt('created_at', 最后一条时间 - 60s)`，首次 `.limit(200)` |
| `moments_cache` / `moments_last_sync` | MomentCircle | 最多 200 条 | `.gt('create_time', lastSyncTime)`，首次 `.limit(200)` |
| `diaries_cache` / `diaries_last_sync` | DiaryPage | 最多 300 条 | `.gt('created_at', lastSync)`，首次 `.limit(500)` |
| `couple_tasks_cache` / `couple_tasks_last_sync` | RecordList | 最多 300 条 | `.gt('create_time', lastSync)`，首次 `.limit(500)` |
| `hloveL_sync_version_v3` / `hlovel_cache_owner` | 全局 | 迁移版本标记 / 缓存账号 | 首次升级、切换账号或退出时重建或清除云端数据缓存 |
| `nebula_messages` / `nebula_sub_messages` / `nebula_copy_version` | 情绪星云 | 情话短句 / 长情话 / 版本标记 | `COPY_VERSION='love_v3'`，版本不符时一次性清除旧文案；用户在「编辑情话」里自定义的内容不会被覆盖 |
| `user_gender_v2` | 全局 | 主题 | 身份由服务器决定；旧 `my-space-identity` 已废弃 |
| `custom_chat_bg` / `quiz_best_score` | 局部 | 壁纸 / 最高分 | 本机私有，不随迁移清除 |

`messages` 同时有 Realtime INSERT 订阅与轮询（活跃 3s / 静默 15s）作为断线兜底；入库统一按 `id` + `create_time_sender` 去重合并，避免重复消息。

**图片消息的缓存特例**：`content` 里超过 30000 字符的 dataURL 在写入 `chat_history_cache` 时会被替换成 `[图片]` 占位，避免撑爆 localStorage。但增量拉取 `gt(created_at)` 不会重新拉旧记录，所以 `ChatRoom.vue` 的 `rehydratePlaceholders()` 在挂载/切回聊天页时按占位消息 `id` 用 `.in('id', ids)` 精准取回真实 dataURL；这个回填**不破坏增量同步**，排查「刷新后显示 [图片] 或黑色破图」时先看这里。

---

## 8. 缓存策略与部署细节

`public/_headers`（Cloudflare Workers Static Assets 按此设置响应头）：

```txt
/*
  X-Content-Type-Options: nosniff
  Cache-Control: public, max-age=0, must-revalidate

/assets/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable
```

> 历史坑：曾经对 `/*` 设了一年 `immutable`，导致 `index.html` 长期强缓存、改了代码页面却不变。根页面必须 `must-revalidate`，只有带哈希的 `/assets/*` 才能长缓存。

`netlify.toml` 仍保留（`npm run build` → `dist` + SPA 回退）；`div[class*="netlify"]` 等屏蔽规则在 `src/assets/global.css`，勿删。

---

## 9. 目录结构

```
├── public/
│   ├── _headers            # CDN 缓存策略（根页面 must-revalidate）
│   ├── manifest.json       # PWA 配置（HloveL, standalone, theme_color #10b84a）
│   ├── icon-192.png / icon-512.png / icon-maskable-512.png / apple-touch-icon.png
│   │                       # iMessage 绿气泡 PNG 图标（勿被 .gitignore 排除）
│   ├── apple-icon.svg      # 旧图标，保留未引用
│   ├── female-bg.jpg / sunset-bg.jpg   # 治愈系背景
│   ├── icon.png            # 根目录截图类文件（被 /*.png 忽略）
│   └── static/
│       ├── photo1.jpg / photo8.jpg / hello-xiaoci.jpg / photo-birthday.jpg
│       ├── icon-*.png      # 功能宫格图标
│       └── gacha/*.jpg     # 16 张盲盒配图（Unsplash）
├── src/
│   ├── assets/global.css   # 全局样式 + CSS 变量令牌（玻璃质感）+ Netlify 挂件屏蔽
│   ├── components/
│   │   ├── MomentCircle.vue  # 朋友圈：整页毛玻璃/发布/点赞/评论/删除/增量同步
│   │   ├── ChatRoom.vue      # 私聊 iMessage：Realtime/轮询/图片占位回填/沉浸式顶栏
│   │   ├── MinePage.vue      # 我的：资料卡/功能宫格/宝宝专属/戳一戳
│   │   ├── DiaryPage.vue     # 心情日历：月历/写看改/配图/增量同步
│   │   ├── RecordList.vue    # 恋爱清单：100 件小事打卡/增量同步
│   │   ├── GachaBox.vue      # 心动盲盒：Stride One 3D 卡/左右滑/开奖/退出
│   │   ├── QuizGame.vue      # 默契挑战
│   │   └── EmotionNebula.vue # 情绪星云：Three.js 卡片 + 情话文案库(love_v3)
│   ├── utils/
│   │   ├── sync.js         # 迁移/换库后一次性清旧缓存（当前 v2）
│   │   ├── image.js        # 选图/canvas 压缩/震动
│   │   ├── birthday.js     # 生日弹层文案与触发
│   │   └── time.js         # 时间戳解析与格式化
│   ├── identity.js         # 显示身份（从已验证成员映射取得）
│   ├── theme.js            # 双主题状态（随身份联动）
│   ├── supabase.js         # Supabase 客户端单例（当前新库 URL + publishable key）
│   ├── App.vue             # 首页主题入口 + 三 Tab + 子页路由 + 悬浮 Dock + 生日弹层 + 未读红点
│   └── main.js             # 入口（先执行 ensureMigratedSync）
├── index.html              # 标题 HloveL + iOS meta + apple-touch-icon
├── wrangler.jsonc          # Cloudflare Workers 静态资源与 SPA 回退
├── netlify.toml            # Netlify 备用部署配置
├── supabase-setup.sql      # 5 张表完整初始化 + 权限 + Realtime
├── vite.config.js          # Vant 按需引入
└── .gitignore              # node_modules / dist / .workbuddy / shots / 根目录 *.png / searched-images
```

---

## 10. 排错清单

| 现象 | 原因与处理 |
| --- | --- |
| 推了代码但页面没变 | 先看 Cloudflare 构建记录是否 Ready，再按第 3 节命令核对线上 JS 文件名与文案；手机强制刷新或换无痕窗口排查 localStorage 缓存 |
| 网站显示的还是旧库内容 | 检查 `src/supabase.js` 的 URL 和 KEY 是否**同时**为新项目；再改 `src/utils/sync.js` 的 `MIGRATION_KEY` 清旧缓存 |
| 请求新库返回 401 | 只换了 URL 没换 publishable key |
| 新建表报 `permission denied` | 按 [安全迁移](SECURITY-SETUP.md) 检查成员绑定与 RLS，勿关闭 RLS 或授予 anon 权限 |
| 私聊收不到实时消息 | 确认 `messages` 已加入 `supabase_realtime` 发布；轮询仍可兜底 |
| push 到 GitHub 不触发 Cloudflare 构建 | GitHub App「Cloudflare Workers and Pages」未授权本仓库，或 Cloudflare 构建连接断开 |
| Cloudflare 构建报要求 Vite ≥ 6 | 保持 `vite@^6.4.6` |
| 图片上传后显示不出来 | 检查是否用了中文/特殊字符文件名；确认字段写入的是可访问 URL 或完整 dataURL |
| 发一条消息出现多条 | Realtime 与轮询重复插入；按 `id` 去重合并，不要两路各自 push |
| 主屏图标空白 / 图标 URL 返回 HTML | `.gitignore` 写成 `*.png` 把 `public/` 图标排除了；改回 `/*.png`，确认线上 `icon-192.png` 等返回 `image/png` 且非 975B 的 index.html |
| 底部导航栏整体靠右、超出屏幕 | Vant `.van-tabbar` 默认 `width:100%` + `content-box`，叠加 margin/padding 会溢出父容器；用 `position:absolute; left/right:12px; box-sizing:border-box` 的悬浮 Dock |
| 秘密基地导航栏与输入栏之间有一条突兀空隙 | 悬浮 Dock 与 `padding-bottom:88px` 上移的输入栏之间露背景；聊天页应隐藏 Dock（`.dock-hidden`）+ 输入栏贴底 + 顶栏返回 |
| 刷新后聊天显示 `[图片]` 文字或黑色破图 | 缓存里的图片占位未回填；检查 `rehydratePlaceholders()` 与 `sync.js` 版本标记（必要时升版本清缓存重建） |
| 盲盒开奖序号显示 00 | 曾用 `prizePool.indexOf(result)`，ref 对象被响应式代理包裹导致索引为 -1；改为 `openBox` 里直接存 `resultNo` |
| 改了星云情话但页面还是旧文案 | 旧设备 localStorage 有 `nebula_messages` / `nebula_sub_messages`；升级 `COPY_VERSION`（当前 `love_v3`）触发一次性覆盖 |
| 线上验证标签页点不动、动画不推进 | 浏览器后台标签页会被节流（CSS 过渡/图片请求暂停）；用本地 `npm run preview` 同代码验证，或把标签页切到前台 |
| CDP 全页截图里固定子页错位/空白 | `position:fixed; inset:0` 子页在 full-page 截图下合成异常；验证时临时改 `position:absolute; inset:0` 再截 |

---

## 11. 工程约定与经验记录

1. **移动端锁定**：`index.html` 的 viewport 与 iOS web-app meta 不可移除；`van-tabbar` 保持 `:fixed="false"` 以免遮挡聊天输入栏。
2. **全屏子页铺背景**：`DiaryPage` / `RecordList` / `GachaBox` / `QuizGame` 用 `position: fixed; inset: 0`，宽屏下会超出 480px 的 app-shell，背景不能写 `transparent`，避免露黑边。
3. **主题令牌**：`src/assets/global.css` 的 `.theme-male` 定义 `--ios-*` 变量，令牌绑在根 `.app-shell`；scoped 样式带 `[data-v-xxx]` 天然覆盖全局默认玻璃规则。无障碍：`prefers-reduced-transparency` 用实底深色，`prefers-reduced-motion` 仅保留透明度变化。
4. **角色与文案统一**：`MinePage.vue` 与 `MomentCircle.vue` 均固定 `theme-female` 视觉，避免两套维护成本；新增文案时不要重新引入按性别分叉的模板。
5. **上线前验证**：`npm run build` → push → 核对线上 bundle 特征字符串；不要靠肉眼猜是否部署完成。
6. **图片资源先体检再入库**：微信图片常有 EXIF 旋转且体积大，先转正 + 限宽 1280 + quality 80 再放进 `public/`。
7. **密钥边界**：`publishable key` 可在前端使用；`Service Role key` 永不写入前端代码、README 或记忆文件。
8. **iOS / iMessage 设计门禁**（来自 `apple-design`、`mobile-design-system`）：44×44pt 触控热区（`::after inset:-4~7px`）、`env(safe-area-inset-bottom)`、输入框 16px 防缩放、`enterkeyhint="send"`、0.5px 描边、`prefers-reduced-motion` / `prefers-reduced-transparency` 降级；玻璃只用于工具栏与朋友圈整页，**秘密基地明确不用毛玻璃/模糊**。
9. **两套缓存版本标记互不影响**：`src/utils/sync.js` 的 `MIGRATION_KEY` 管 5 张业务表缓存，`EmotionNebula.vue` 的 `COPY_VERSION` 管情话文案；升版本时只影响对应的键，别一次全清。
10. **不要往数据库插测试数据**：曾经插入 200KB 随机假图，经 Realtime 进了 localStorage 缓存，服务端删除后前端只监听 INSERT 不会清理，最后靠 v1→v2 版本标记重建缓存才解决。验证发图功能用真实小图或直接读现有 id=115 的消息。
11. **悬浮 Dock 与页面留白是一套**：Dock 用绝对定位脱离流，三页必须各自留底部安全间距（朋友圈 106px、我的页 104px），聊天页则反过来隐藏 Dock 让输入栏贴底。
12. **上线验证看证据**：`npm run build` → push → 核对线上 bundle 特征字符串与静态资源状态码（如 `/static/gacha/hotpot.jpg` 200 `image/jpeg`），不要靠肉眼猜是否部署完成。

---

## 12. 迭代记录（提交索引，倒序）

README 主体写于 `f863e87`，之后的改动按主题归到下面，需要回溯时直接 `git show <提交号>`。

| 提交 | 主题 | 一句话说明 |
| --- | --- | --- |
| `2ebe8ef` | 心动盲盒 Stride One 化 | 3D 图片卡旋转下落、16 张 Unsplash 配图、左右滑/拖拽/键盘/分类切换、落点槽、X 退出键、修开奖序号 00 |
| `ba9e0bc` | 沉浸式导航 + 情话星云 | 秘密基地隐藏 Dock/输入栏贴底/iOS 返回；按中文情书教练技能重写 40 短句 + 24 长情话，加 `love_v3` 版本覆盖 |
| `a58b616` | Dock 真悬浮 | 改绝对定位 `left/right:12px`，左右留白透出页面内容，三页补安全间距 |
| `656b2bc` | Dock 靠右溢出修复 | `box-sizing:border-box; width:auto; align-self:center`，修正 Vant 默认宽导致右溢 34px |
| `6a10eb7` | PWA 图标入库 | `.gitignore` 从 `*.png` 改 `/*.png`，4 张 iMessage 图标上线 |
| `8be5465` | iMessage 视觉批次 | 天蓝渐变气泡、iOS 发布按钮、macOS/iPadOS Dock 长轨、PWA 绿气泡图标 |
| `8e0e952` | 宝宝专属 | 菜单改名、去 blur、白字提亮加阴影 |
| `088633c` | 图片占位回填 | 新增 `rehydratePlaceholders()`，修复刷新后 `[图片]` / 黑色破图 |
| `974a3f4` | 移动设计规范 | 44pt 热区、安全区、`enterkeyhint`、16px 输入框 |
| `00142b4` | 秘密基地 iMessage 化 | iOS 顶栏/工具栏、灰+蓝气泡、缓存版本升级 v2、清测试假图 |
| `2042211` | 秘密基地 UI 统一 | 删 `theme-male` 分支、圆形 SVG 图标、压缩参数 720/0.7、实测发照片与增量请求 |
| `c167c82` | 去模糊 | 按用户要求移除秘密基地全部 `backdrop-filter`，背景换 `photo-birthday.jpg` |
| `348f202` / `f2fd285` / `3eab3ad` | 玻璃可读性 | 顶部渐变 scrim、深色 tint、白字阴影、隐藏滚动条、修 Vant 激活白底 |
| `88ecdd3` | 液态玻璃重构 | 朋友圈整页单层玻璃、我的页减少玻璃区、底部 tab 换 SF Symbols SVG |
| `f863e87` | README 初版 | 工作流、上传方式、Supabase 规范、缓存/增量、排错 |
| `9b2612e` ~ `a31ff0e` | 男女页面统一与文案 | 我的页/朋友圈统一 linda 布局、甜度 99%、最美宝宝、宝宝生日 2005-07-05 |
| `307d1bb` | 缓存与增量同步 | 5 张表首次全量、之后 `gt()` 增量，`sync.js` 版本标记 |
| `a7d7f64` ~ `6d8b32a` | 部署与数据 | Cloudflare 自动部署授权、uniCloud 579 条迁移、新 Supabase 换库、`HloveL` 命名与头像 |

**累计成果**：GitHub 推送 → Cloudflare 自动部署（约 40 秒）→ 线上 `https://hank-linda-love.hankhills979.workers.dev/`；数据 584 条全部迁到新库；UI 完成 Apple Design / iMessage / iPadOS Dock 三轮重构；盲盒与情话星云两个玩法重做并配图。

---

## 13. 额度、工具链与验证方法

### 13.1 额度（已核查，2026-12-27）

| 平台 | 结论 |
| --- | --- |
| Cloudflare Workers Static Assets | 纯静态资源请求「served at no charge」，Metrics 无计费 Invocations；GitHub push 自动构建约 40 秒 |
| Supabase | Free Plan、2 个项目、Spend cap 已启用、账单 $0.00、周期 09 Dec 2026–09 Jan 2027；数据库 0.5GB/项目，实测约 584 条 / 230KB（约 0.05%），2 用户 + 增量同步远低于带宽限额 |

### 13.2 用到的技能 / 工具（以后改 UI 或找图可复用）

- `apple-design`、`mobile-design-system`：iOS HIG 审查与 44pt / 安全区门禁。
- `motionsites-web-builder`（参考 Smoothie Slider / Vasari Shelf Hero）、`walk-in`（落点叙事）：盲盒 3D 换卡与 `THE LITTLE SHOP` 落点槽。
- `qingshu-letter-coach-plus`（中文情书教练，`Gen Safe / Socket 0 alerts / Snyk Low`）：情话风格规则——具体日常细节承载情感、克制、避免成语堆砌与网络梗、每句尽量 <28 字。
- `github-skills-hub` / `find-skills-cli76`：检索与安装技能；`web-access`：通过 CDP 通道直连浏览器取真实图片地址（Unsplash 17 个主题搜索页 → `images.unsplash.com/photo-*`）。
- `delivery-no-pseudoblock` / `delivery-quality-gate`：交付前质量闸门。

> 技能本体在 `C:/Users/27811/.workbuddy/skills/`（部分同时装到 `~/.claude/skills/`），不属于本仓库；项目内的 `.workbuddy/memory/` 与 `.workbuddy/tmp_export/` 不进 Git。

### 13.3 线上 / 本地验证命令

```bash
# 1) 线上当前 bundle 与特征字符串
JS=$(curl -s "https://hank-linda-love.hankhills979.workers.dev/" | grep -o '/assets/index-[A-Za-z0-9_-]*\.js' | head -1)
curl -s "https://hank-linda-love.hankhills979.workers.dev$JS" | grep -o -m1 -E "dock-hidden|REAL LOVE|love_v3"

# 2) 静态资源是否真的上线（防 SPA fallback）
curl -s -o /dev/null -w "%{http_code} %{content_type} %{size_download}\n" \
  "https://hank-linda-love.hankhills979.workers.dev/static/gacha/hotpot.jpg"

# 3) 本地预览打包产物
npm run build && npm run preview -- --port 4173 --strictPort
```

CDP 浏览器通道（`web-access` skill，`http://localhost:3456`）常用端点：`/new`（POST body=URL，创建**后台**标签页）、`/navigate?target=ID`、`/eval?target=ID`、`/click?target=ID`、`/screenshot?target=ID&file=...`、`/close?target=ID`。

> **验证时的浏览器注意事项**：该通道连的是日常使用的 Edge（`edge://inspect/#remote-debugging` 打开的 9222 端口），`/new` 创建的标签页由 proxy 管理，**闲置 15 分钟会自动关闭**；验证完请用 `/close` 关掉自己创建的标签页，不要动其他标签页。它不会修改主页、新标签页、快捷方式或壁纸设置。全屏子页（`position:fixed`）在 full-page 截图下会合成错位，临时改 `position:absolute; inset:0` 再截即可。
