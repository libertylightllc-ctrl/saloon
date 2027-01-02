"""cmp.py <folder> <before.json> <after.json>: everything before and after the save; only what the file does is allowed."""
import json,sys
E=json.load(open(sys.argv[1]+'/expect.json')); a,b=[json.load(open(f))['rows'][0] for f in sys.argv[2:4]]; bad=0; OLD,NEW,TAB,TRG,IDX=[set(E[k]) for k in ('OLD','NEW','TAB','TRG','IDX')]; seen=set()
def ok(k,n,x,y):
    if k=='fns' and n.split('(')[0] in E.get('SIG',[]): seen.add(n.split('(')[0]); return x is None or y is None
    if k=='fns': f=n.split('(')[0]; seen.add(f); return (f in NEW and x is None) or (f in OLD and x and y and x.split('|',1)[1]==y.split('|',1)[1])
    if k=='content' and n in E.get('GROW',{}): return int(y.split(':')[0])==int(x.split(':')[0])+E['GROW'][n]
    if k=='cron': return n in E.get('CRON',[]) and x is None
    if k in('content','access'): return n in TAB and x is None and (k=='access' or y=='0:')
    if k=='pol': return n in E.get('POL',[]) and x and y
    if k=='trg': return n.split('/')[1] in TRG and x is None
    if k=='idx': return n in IDX and x is None
    if k=='cols': return x is None and (n in E['COL'].split(',') or n.split('.')[0] in TAB)
    if k=='cons': return bool(y) and n in E.get('CONS',[]) or x is None and n.split('.')[0] in TAB
    if k=='spol': return n in E.get('SPOL',[]) and y is None
    return False
print(a['t0'],'->',b['t0'])
for k in a:
    if k=='t0': continue
    x,y=a[k],b[k]
    if not isinstance(x,dict):
        g=x==y or (k=='mig' and y==E['mig']) or (k=='triggers' and int(y)==int(x)+E.get('TRGN',len(TRG))); bad+=not g; print('same' if x==y else 'as written' if g else 'DIFFERENT',k,str(x)[:16],str(y)[:16]); continue
    L=[n for n in sorted(set(x)|set(y)) if x.get(n)!=y.get(n)]; w=[n for n in L if not ok(k,n,x.get(n),y.get(n))]; bad+=len(w)
    t=lambda c:sum(int(v.split(':')[0]) for v in c.values())
    print('DIFFERENT' if w else 'as written' if L else 'same',k,len(x),'->',len(y),f'rows {t(x)} -> {t(y)}' if k=='content' else '',f'({len(L)} as planned)' if L and not w else '',[(n,x.get(n),y.get(n)) for n in w][:8])
g=seen>=OLD|NEW; bad+=not g; print('changed functions',len(seen&OLD),'of',len(OLD),', new',len(seen&NEW),'of',len(NEW)); print('DIFFERENCES',bad); sys.exit(bad>0)
