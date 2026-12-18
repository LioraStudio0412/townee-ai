#!/usr/bin/env python3
"""一键应用 126 邮箱 SMTP + 邮件模板（需先在 ~/.townee/secrets.env 填好 SMTP_USER / SMTP_PASS）。
用法：python3 scripts/apply_email_config.py"""
import json, os, urllib.request, urllib.error
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
env = {}
for line in open(os.path.expanduser('~/.townee/secrets.env')):
    if '=' in line and not line.startswith('#'):
        k, v = line.strip().split('=', 1); env[k] = v
REF = 'giqsiifatfsfzelhyrrv'
patch = {
    'smtp_host': env.get('SMTP_HOST', 'smtp.126.com'),
    'smtp_port': str(env.get('SMTP_PORT', '465')),
    'smtp_user': env['SMTP_USER'],
    'smtp_pass': env['SMTP_PASS'],
    'smtp_admin_email': env['SMTP_USER'],
    'smtp_sender_name': 'Townee AI',
    'smtp_max_frequency': 60,
    'rate_limit_email_sent': 30,   # 自定义 SMTP 的常规额度；默认 2 封/小时会很快用完
    'mailer_otp_length': 6,
    'mailer_otp_exp': 900,
}
subjects = {
    'confirmation': '【Townee AI】你的注册验证码',
    'magic_link': '【Townee AI】你的登录验证码',
    'recovery': '【Townee AI】重置密码验证码',
    'email_change': '【Townee AI】确认换绑邮箱',
    'reauthentication': '【Townee AI】身份验证码',
    'password_changed_notification': '【Townee AI】你的登录密码已修改',
    'email_changed_notification': '【Townee AI】你的绑定邮箱已修改',
}
for k, subj in subjects.items():
    p = os.path.join(ROOT, 'supabase', 'email-templates', k + '.html')
    patch['mailer_subjects_' + k] = subj
    patch['mailer_templates_%s_content' % k] = open(p, encoding='utf-8').read()
req = urllib.request.Request('https://api.supabase.com/v1/projects/%s/config/auth' % REF, data=json.dumps(patch).encode(),
                             headers={'Authorization': 'Bearer ' + env['SUPABASE_ACCESS_TOKEN'], 'content-type': 'application/json'}, method='PATCH')
try:
    r = urllib.request.urlopen(req, timeout=40); d = json.loads(r.read())
    print('ok', r.status, '| smtp', d.get('smtp_host'), d.get('smtp_port'), d.get('smtp_user'), '| tpl', len(d.get('mailer_templates_confirmation_content') or ''))
except urllib.error.HTTPError as e:
    print('fail', e.code, e.read()[:300])
