"""back.py ns|sf <defs.json> <out.sql>: the way back from the functions as they were. Only after the owner's yes; the app and the senders go back first."""
import json,sys
J,f,out=sys.argv[1:4]; D=json.load(open(f)); D=D['rows'][0]['r'] if 'rows' in D else D; E=json.load(open(J+'/expect.json'))
assert set(D)=={'ns':{'dispatch_push()','dispatch_plan_alerts()'},'sf':{'dashboard_today(uuid)','on_user_email_confirmed()','take_booking_reminders(integer)'},'mg':{'help_getting_started(uuid)'}}[J],set(D)
o="-- Way back for file %s.\nbegin;\nset local lock_timeout = '4s';\nset local statement_timeout = '8s';\n"%E['mig']
if J=='sf': o+='drop function public.take_booking_reminders(int);\ndrop function public.email_taken(text);\n'
for k in sorted(D): o+=D[k].rstrip()+';\n'
if J=='sf': o+='revoke execute on function public.take_booking_reminders(int) from public, anon, authenticated;\ngrant execute on function public.take_booking_reminders(int) to service_role;\n'
elif J=='ns':
    on=dict(console_note_salon='businesses',console_note_plan='plan_events',console_note_pilot='pilot_applications',console_note_card_new='card_payments',console_note_card='card_payments')
    for t in E['TRG']: o+=f'drop trigger {t} on public.{on[t]};\n'
    o+='drop index public.card_payments_pending;\n'
    args=dict(admin_console_phone_on='text, text, text, text, text',admin_console_phone_off='text',admin_console_phone_test='text',record_console_alerts='jsonb',console_emails_sent='date',unclaim_console_email='uuid',console_alert_facts='public.console_alerts')
    for n in E['NEW']: o+=f"drop function public.{n}({args.get(n,'')});\n"
    o+='drop table public.console_alerts;\ndrop table public.console_phones;\nalter table public.platform_admins drop column alerts_seen_at;\n'
o+=f"delete from supabase_migrations.schema_migrations where version = '{E['mig']}';\ncommit;\n"
open(out,'w').write(o)
