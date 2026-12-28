"""cmp.py <folder> <before.json> <after.json>: everything on live before and after a save; only what the file does is allowed."""
import json,sys
D=sys.argv[1]; E=json.load(open(D+'/expect.json')); a,b=[json.load(open(f))['rows'][0] for f in sys.argv[2:4]]; bad=0
OLD,NEW,NT,NC=map(set,(E['OLD'],E['NEW'],E['NT'],E['NC'])); TRG,POL,CONS=set(E['TRG']),set(E['POL']),set(E['cons'])
rights=lambda r:sorted((n.split('(')[0],v.split('|',1)[1]) for n,v in r.items()); seen=set()
def ok(k,n,x,y):
    if k=='fns': f=n.split('(')[0]; seen.add(f); return (f in NEW and x is None) or f in OLD
    if k=='cols': return (x is None and (n in NC or n.split('.')[0] in NT)) or False
    if k=='content': return (n in NT and x is None and y=='0:') or (n=='advanced_features' and int(y.split(':')[0])==int(x.split(':')[0])+E['feat'])
    if k=='access': return n in NT and x is None
    if k=='trg': return x is None and n.split('/')[1] in TRG
    if k=='cons':
        t,c=n.split('.',1); return x is None and (t in NT or c in CONS or any(c.startswith(q.replace('.','_')) for q in NC))
    if k=='cron': return x is None and n=='booking-push-end'
    if k=='pol': return (x is None and n in POL) or (x is not None and y is not None and n in set(E['POLC']))
    return False
print(a['t0'],'->',b['t0'])
for k in a:
    if k=='t0': continue
    x,y=a[k],b[k]
    if not isinstance(x,dict):
        g=x==y or (k=='mig' and y==E['mig']) or (k=='triggers' and int(y)==int(x)+len(TRG)); bad+=not g; print('same' if x==y else 'as written' if g else 'DIFFERENT',k,str(x)[:16],str(y)[:16]); continue
    L=[n for n in sorted(set(x)|set(y)) if x.get(n)!=y.get(n)]; w=[n for n in L if not ok(k,n,x.get(n),y.get(n))]; bad+=len(w)
    t=lambda c:sum(int(v.split(':')[0]) for v in c.values())
    print('DIFFERENT' if w else 'as written' if L else 'same',k,len(x),'->',len(y),f'rows {t(x)} -> {t(y)}' if k=='content' else f'({len(L)} as planned)' if L else '',[(n,x.get(n),y.get(n)) for n in w][:8])
ra=[r for r in rights(a['fns'])]; rb=[r for r in rights(b['fns']) if r[0] not in NEW]
if ra!=rb: bad+=1; print('DIFFERENT rights of old functions',set(ra)^set(rb))
g=seen&OLD==OLD and seen&NEW==NEW; bad+=not g; print('changed functions',len(seen&OLD),'of',len(OLD),', new',len(seen&NEW),'of',len(NEW)); print('DIFFERENCES',bad); sys.exit(bad>0)
