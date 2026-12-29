# HloveL 双人权限迁移指南

此分支修复数据库配置与登录界面，**不代表线上已经修复**。请先在独立 Supabase 测试项目验证；不要把真实数据或密钥发到聊天/GitHub。合并 main 会触发生产构建，请先确认迁移窗口。

## 改了什么

- 使用 Supabase Auth 邮箱 + 密码登录，App 在验证 Auth 用户和成员映射前不会挂载聊天、日记等页面。删除旧链接 / 本机身份冒充入口。
- `couple_members` 表仅接受两个不同的 Auth 用户 UUID，固定对应 `user_a` (linda) / `user_b` (hank)。只有数据库管理员可维护映射；非成员即使能登录 Auth 也无权读取任何业务表。
- 五张业务表启用 RLS（行级权限）并撤销匿名表和列权限，将客户端操作限制到现有功能。新内容的身份必须匹配 Auth UUID；共享点赞/评论、双方删除共享消息/动态、编辑日记内容及戳一戳仍保留。编辑日记不再覆盖原作者。
- 保留旧行及 ID，保留 Realtime 发布。退出账号清云端同步缓存，不删除数据库记录，也不删除本机自定义壁纸、情话等设置。
- 双方是同一个共享空间的成员，仍可读共享记录。不是端到端加密，也不阻止其中一个授权成员删除共享内容。静态文件和本机数据见下方。

## 上线前（项目所有者执行）

1. 在 Supabase 项目确认当前 Security Advisor、Policies、Data API 设置。导出或备份五张业务表和现有策略；如果自己额外添加了策略，先审查本脚本替换行为。不要删除原项目或旧数据。
2. 到 Authentication 的用户注册设置关闭新用户注册和匿名登录；确认 Email/Password 登录已启用。由管理员在 Authentication → Users 创建两位用户（确认邮箱状态，按界面选项设置可靠的独立密码）。不开放自助注册入口。不要使用相同密码。记录两人的真实 UUID，仅保存在你自己的后台。
3. **在隔离测试项目**执行根目录 `supabase-setup.sql`。脚本事务会创建/补充表、替换这六张表的旧权限策略、保留历史记录并立即禁止未授权的客户端。不会要求 service role key，也不会自动登录或加入成员。执行后、绑定和前端部署前，旧版 App 将暂时无法读写云端数据；对生产安排短维护窗口。
4. 在 SQL Editor 以管理员身份替换以下两个占位 UUID 再执行（不要将真实 UUID 或密码提交到仓库）。若已经有成员映射，请先检查，避免绑定错账号。这个操作只是配置新成员，不迁移或重写任何历史身份值。

   ```sql
   begin;
   insert into public.couple_members (user_id, profile_id)
   values ('<linda 的 Auth UUID>'::uuid, 'user_a'),
          ('<hank 的 Auth UUID>'::uuid, 'user_b');
   commit;
   ```

   两条映射必须对应各自本人；登录后点击「我的」个人卡片检查身份。如果需要更换账号，由管理员更新映射；不要给客户端开放成员表写权限。
5. 使用测试项目的 URL 和 publishable key 设置本地 `VITE_SUPABASE_URL` 与 `VITE_SUPABASE_PUBLISHABLE_KEY`，启动 Vite。分别在两个浏览器测试：
   - 未登录 / 无效密码 / 非成员账号：不能进入或读写业务表；旧 `?user=hank` 不再有任何登录作用。
   - 两个正常账号：身份固定，发文字和图片消息、接收实时消息、编辑日记、动态赞/评、打卡、戳一戳、退出后重新登录；确认原有记录数量和内容。
   - 在批准生产切换前，检查 Security Advisor 和 Data API 暴露的 schema、表/视图/数据库函数，没有额外的绕过路径。只在隔离环境用假数据做权限验证，不查询他人的真实私密记录。
6. 测试通过后安排生产维护窗口：先确认两位生产账号和备份，执行同一 SQL 和两条正确映射，然后发布对应前端并确认两个手机登录、数据和实时功能正常。不要为了恢复旧版而关闭 RLS / 恢复 anon 权限。遇到问题先保持拒绝未授权访问，修正 mapping、策略或前端再继续。

## 本地自动测试（不会连接线上数据库）

- `npm ci && npm run build`：正常生产构建。
- `npm install --no-save --package-lock=false @electric-sql/pglite playwright-core`（仅测试工具，不改变项目运行依赖）。
- `node --test tests/rls.test.mjs`：独立的 PostgreSQL WASM 实例，模拟 Supabase Auth 角色，检查匿名/非成员、两位成员、身份冒充、共享功能及迁移数据保留。
- 启动本地 Vite（见测试头注释；Windows PowerShell 用 `$env:VITE_SUPABASE_URL='http://127.0.0.1:55439'` 与 `$env:VITE_SUPABASE_PUBLISHABLE_KEY='local-test-key'`），再 `node --test tests/auth-ui.test.mjs`。需本地 Chrome/Chromium（可用 CHROMIUM_PATH 指定）。测试拦截假 API，不连接真实项目。Realtime 实际投递仍需测试 Supabase 项目双端验证。

## 数据库之外还有哪些隐私问题？

Supabase 权限只保护数据库。当前 GitHub 仓库为公开仓库，`public/` 中的照片等静态资源和打包进去的文字/代码不会因登录界面或 RLS 变为私密。如果有不应公开的静态资源，需要单独审查，将静态访问改成有身份保护的服务或私有 Storage，并处理仓库可见性及过去已公开的历史。设备上的本地自定义内容也不是加密存储；请使用有锁屏保护的可信设备。这一分支没有移动或删除任何照片/历史。如果旧 Supabase 项目还有真实数据副本，也需要单独核查权限（不要擅自删除）。
