# Townee AI

基于 DeepSeek 的 AI 对话应用，网页版与安卓 App 共用同一份前端。

- 深度思考 / 快速回答、联网搜索（带来源）、图片理解、语音朗读
- 邮箱注册登录、对话云端同步、换设备登录不丢记录
- 网页版随仓库更新自动发布；App 版启动时检查更新并热更新

## 在线访问

<https://liorastudio0412.github.io/townee-ai/>

## 目录

| 路径 | 内容 |
| --- | --- |
| `app/src/` | 前端源码：`head.html`、`body.html` 与 `js/00~08` 分片 |
| `app/assets/` | 素材（logo、模型图标、App 图标） |
| `app/build.py` | 构建脚本：合并成单文件 `dist/index.html`，素材内联成 data URL |
| `backend/supabase/` | 数据库迁移、Edge Functions（`chat` / `tts` / `check` / `account`）、邮件模板 |
| `backend/scripts/` | 一次性配置脚本（SMTP 与邮件模板） |
| `.github/workflows/pages.yml` | 推送后自动构建并发布到 GitHub Pages |

## 本地构建

```bash
SUPABASE_URL=https://<ref>.supabase.co SUPABASE_ANON_KEY=<anon> ./app/build.sh
```

产物是 `app/dist/index.html`，单文件、可离线打开。

## 后端

- 数据库与登录：Supabase（新加坡）
- AI：DeepSeek 开放平台（对话、联网搜索、朗读）
- 邮件：126 邮箱 SMTP

```bash
cd backend
npx supabase link --project-ref <ref>
npx supabase db push
npx supabase functions deploy chat
npx supabase functions deploy tts
npx supabase functions deploy account
npx supabase functions deploy check --no-verify-jwt
```

## 安全说明

仓库里没有任何密钥。

- `SUPABASE_URL` / `SUPABASE_ANON_KEY` 是公开的客户端配置，由 GitHub Actions secrets 在构建时注入；anon key 只能访问受行级权限保护的数据。
- DeepSeek API Key、邮箱授权码、`service_role` 只存在于 Supabase 服务端（Edge Functions 的 secrets 与 Auth 的 SMTP 配置），前端与仓库都拿不到。
