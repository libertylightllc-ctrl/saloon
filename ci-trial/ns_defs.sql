select json_object_agg(p.oid::regprocedure::text, pg_get_functiondef(p.oid)) as r from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in ('dispatch_push','dispatch_plan_alerts')
