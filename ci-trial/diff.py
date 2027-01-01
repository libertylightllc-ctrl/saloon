import json,sys
a,b=[json.load(open(f))['rows'][0] for f in sys.argv[1:3]]; bad=0
print(a['t0'],'->',b['t0'])
for k in a:
    if k=='t0': continue
    x,y=a[k],b[k]
    if isinstance(x,dict):
        d=[(n,x.get(n),y.get(n)) for n in sorted(set(x)|set(y)) if x.get(n)!=y.get(n)]
        t=lambda c:sum(int(v.split(':')[0]) for v in c.values())
        print('DIFFERENT' if d else 'same',k,len(x),len(y),(f'rows {t(x)} {t(y)}' if k=='content' else ''),d[:8]); bad+=len(d)
    else: print('same' if x==y else 'DIFFERENT',k,str(x)[:20],str(y)[:20]); bad+=x!=y
print('DIFFERENCES',bad)
