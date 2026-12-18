-- GitHub 授权账号表：GitHub 用户编号 ↔ 账号。只有服务端（Edge Function）能读写，客户端没有任何权限。
create table if not exists public.gh_accounts (
  github_id bigint primary key,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  login text not null default '',
  avatar text not null default '',
  created_at timestamptz not null default now()
);
alter table public.gh_accounts enable row level security;
