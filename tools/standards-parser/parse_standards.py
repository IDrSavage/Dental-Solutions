import sys,re,json
src,chapters_json,out=sys.argv[1],sys.argv[2],sys.argv[3]
chap_codes=json.loads(chapters_json)  # [[code,title],...]
codes='|'.join(c for c,_ in chap_codes)
lines=open(src,encoding='utf8').read().replace('¶',"'").replace('µ',"'").replace('³','"').replace('´','"').translate({c:c+29 for c in range(1,32) if c not in (9,10,13)}).split('\n')
ar=re.compile(r'[؀-ۿﭐ-﻿]')
def junk(l):
    s=l.strip()
    return (not s) or s.startswith('Licensed by CBAHI') or re.fullmatch(r'[\d\s|Pa-g]*(P a g e)?',s) or (ar.search(s) and not re.search(r'[A-Za-z]{3}',s))
# body starts at first standard line followed (within 4 lines) by its first substandard
std_re=re.compile(r'^[\s)\\\\]*((?:%s)\.(\d+))\.?(?:\s*(\(C\)))?\s+(\S.*)$'%codes)
sub_re=re.compile(r'^[\s)\\\\]*((?:%s)\.(\d+)\.(\d+))\.?\s+(\S.*)$'%codes)
core_re=re.compile(r'^\s*\(C\)\s*(.*)$')
start=None
for i,l in enumerate(lines):
    m=std_re.match(l)
    if m and any(sub_re.match(x) and sub_re.match(x).group(1).startswith(m.group(1)+'.') for x in lines[i+1:i+8]):
        start=i;break
stds=[];cur=None;mode=None;sub=None
for l in lines[start:]:
    if junk(l): 
        continue
    s=l.strip()
    if re.match(r'^(Glossary|References|Bibliography|Appendix)',s) and cur and mode=='exp' and len(stds)>5:
        # stop at glossary only after last chapter
        if cur['code'].split('.')[0]==chap_codes[-1][0]: break
    m=sub_re.match(l)
    if m and cur and m.group(1).startswith(cur['code']+'.'):
        sub={'code':m.group(1),'text':m.group(4).strip()};cur['subs'].append(sub);mode='sub';continue
    m=std_re.match(l)
    if m and not sub_re.match(l):
        code=m.group(1)
        if cur is None or code!=cur['code']:
            cur={'code':code,'stmt':m.group(4).strip(),'core':bool(m.group(3)),'subs':[],'exp':[]};stds.append(cur);mode='stmt';continue
    if cur is None: continue
    if core_re.match(l) and mode=='stmt':
        cur['core']=True; cur['stmt']+=' '+core_re.match(l).group(1).strip(); continue
    if s in('Explanation','Intent'): mode='exp';continue
    if re.match(r'^(Chapter [IVX]+|CHAPTER)',s): mode='skip';continue
    if mode=='stmt': cur['stmt']+=' '+s
    elif mode=='sub': sub['text']+=' '+s
    elif mode=='exp': cur['exp'].append(s)
# dedupe: keep first occurrence of each code
seen=set();res=[]
for x in stds:
    if x['code'] in seen: continue
    seen.add(x['code']);x['exp']=' '.join(x['exp']);res.append(x)
json.dump(res,open(out,'w',encoding='utf8'),ensure_ascii=False,indent=1)
from collections import Counter
print(len(res),sum(len(x['subs']) for x in res),Counter(x['code'].split('.')[0] for x in res),'core',[x['code'] for x in res if x['core']])
