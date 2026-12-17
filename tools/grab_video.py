import sys, os, subprocess, json, urllib.request, time
sys.path.insert(0, r'E:/cc project/wuwa bp/tools')
from bili import Bili, UA
bvid=sys.argv[1]; outdir=os.path.join(r'E:/cc project/wuwa bp/videos', bvid); os.makedirs(outdir, exist_ok=True)
b=Bili()
v=b.get('web-interface/view',{'bvid':bvid},wbi=False).get('data') or {}
cid=v.get('cid'); dur=v.get('duration',0)
print('title',v.get('title'),'dur',dur,'cid',cid)
if not cid: sys.exit(1)
d=b.get('player/wbi/playurl',{'bvid':bvid,'cid':str(cid),'qn':64,'fnval':16,'platform':'pc'},ref=f'https://www.bilibili.com/video/{bvid}/')
data=d.get('data') or {}; dash=data.get('dash') or {}
vs=[x for x in dash.get('video',[]) if x.get('codecs','').startswith('avc')]
if not vs: print('no avc', d.get('code'), d.get('message')); sys.exit(1)
vs.sort(key=lambda x:x.get('id',0), reverse=True)
vv=vs[0]
au=[x for x in dash.get('audio',[])]
au.sort(key=lambda x:x.get('id',0), reverse=True)
def dl(url,path):
    if os.path.exists(path) and os.path.getsize(path)>1000: return
    req=urllib.request.Request(url,headers={'Referer':f'https://www.bilibili.com/video/{bvid}/','User-Agent':UA})
    with urllib.request.urlopen(req,timeout=120) as r, open(path,'wb') as f:
        while True:
            chunk=r.read(1<<16)
            if not chunk: break
            f.write(chunk)
    print('saved',path,os.path.getsize(path))
dl(vv['baseUrl'], os.path.join(outdir,'video.m4s'))
if au: dl(au[0]['baseUrl'], os.path.join(outdir,'audio.m4s'))
json.dump({'bvid':bvid,'title':v.get('title'),'duration':dur,'desc':v.get('desc',''),'pubdate':v.get('pubdate')}, open(os.path.join(outdir,'meta.json'),'w',encoding='utf-8'), ensure_ascii=False)
