"""cmp.py <folder> <before.json> <after.json>: everything before and after the save; only what file 243 does is allowed."""
import json,sys
E=json.load(open(sys.argv[1]+'/expect.json')); a,b=[json.load(open(f))['rows'][0] for f in sys.argv[2:4]]; bad=0; OLD,NEW=set(E['OLD']),set(E['NEW']); seen=set()
def ok(k,n,x,y):
    if k=='fns': f=n.split('(')[0]; seen.add(f); return (f in NEW and x is None) or (f in OLD and x and y and x.split('|',1)[1]==y.split('|',1)[1])
    if k=='pol': return n=='notifications/people read their own current notifications' and x and y
    if k=='cron': return n=='booking-alerts-60-days' and x is None
    if k=='idx': return n=='notifications_member_entity_idx' and x is None
    return False
print(a['t0'],'->',b['t0'])
for k in a:
    if k=='t0': continue
    x,y=a[k],b[k]
    if not isinstance(x,dict):
        g=x==y or (k=='mig' and y==E['mig']) or (k=='ended_unread' and int(y)==0); bad+=not g; print('same' if x==y else 'as written' if g else 'DIFFERENT',k,str(x)[:16],str(y)[:16]); continue
    L=[n for n in sorted(set(x)|set(y)) if x.get(n)!=y.get(n)]; w=[n for n in L if not ok(k,n,x.get(n),y.get(n))]; bad+=len(w)
    t=lambda c:sum(int(v.split(':')[0]) for v in c.values())
    print('DIFFERENT' if w else 'as written' if L else 'same',k,len(x),'->',len(y),f'rows {t(x)} -> {t(y)}' if k=='content' else '',f'({len(L)} as planned)' if L and not w else '',[(n,x.get(n),y.get(n)) for n in w][:8])
g=seen>=OLD|NEW; bad+=not g; print('changed functions',len(seen&OLD),'of',len(OLD),', new',len(seen&NEW),'of',len(NEW)); print('DIFFERENCES',bad); sys.exit(bad>0)
