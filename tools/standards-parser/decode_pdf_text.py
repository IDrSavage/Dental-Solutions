import sys,re,math,collections
src,dst=sys.argv[1],sys.argv[2]
txt=open(src,encoding='utf8').read()
def dec(t): return ''.join(chr(ord(c)+29) if 1<=ord(c)<=93 else ('fi' if c=='¿' else ('fl' if c=='À' else c)) for c in t)
norm=re.findall(r'\b[a-z]{3,}\b',txt)
bg=collections.Counter()
for w in norm:
    w='^'+w+'$'
    for a,b in zip(w,w[1:]): bg[a+b]+=1
tot=sum(bg.values())+1
def score(s):
    ws=re.findall(r'[A-Za-z]+',s); 
    if not ws: return -99
    sc=n=0
    for w in ws:
        w='^'+w.lower()+'$'
        for a,b in zip(w,w[1:]): sc+=math.log((bg[a+b]+0.1)/tot); n+=1
    return sc/n
def fixseg(seg):
    if re.fullmatch(r"\s*[\d.,\-]+\s*",seg): return seg
    # seg = text between 2+ spaces (columns)
    d=re.sub(r'[\x01-\x1f\x21-\x5d¿À]+',lambda m:dec(m.group(0)),seg)
    if score(d)>score(seg)+0.5:
        def rest(m):
            t=m.group(0); r=''.join(chr(ord(c)-29) for c in t)
            return r if re.fullmatch(r'(LD|PC|DL|MOI|IPC|FMS|[A-Z]{2,4})\.[0-9.]+',r) else t
        return re.sub(r'[\x60-\x7e][\x40-\x7e]*K[\x4d-\x56K]+',rest,d)
    return seg
out=[]
for line in txt.split('\n'):
    parts=re.split(r'( {2,}|\t)',line)
    out.append(''.join(p if (i%2 or not p.strip()) else fixseg(p) for i,p in enumerate(parts)))
open(dst,'w',encoding='utf8').write('\n'.join(out))
