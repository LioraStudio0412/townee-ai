-- 本地生成的 id（c_xxx / m_xxx）不是 uuid：改成 text，由客户端提供
-- 外键要先摘掉再改类型，改完重新挂上（否则 uuid → text 无法建立外键）
alter table public.messages drop constraint if exists messages_conv_id_fkey;
alter table public.conversations alter column id drop default;
alter table public.conversations alter column id type text using id::text;
alter table public.messages alter column id drop default;
alter table public.messages alter column id type text using id::text;
alter table public.messages alter column conv_id type text using conv_id::text;
alter table public.messages add constraint messages_conv_id_fkey foreign key (conv_id) references public.conversations(id) on delete cascade;
-- 是否已设置登录密码（仅用于登录页判断走密码还是验证码，真正的校验在 Supabase Auth）
alter table public.profiles add column if not exists has_pwd boolean not null default false;
