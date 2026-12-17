import urllib.request, json, time, sys, os, concurrent.futures
sys.stdout.reconfigure(encoding='utf-8')
UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
BASE=r'E:/cc project/wuwa bp/raw'
outdir=os.path.join(BASE,'wuwacalc','wuwacalc_details'); os.makedirs(outdir,exist_ok=True)
items=json.load(open(os.path.join(BASE,'wuwacalc','wuwacalc_schemes_list.json'),encoding='utf-8'))
def get(url, tries=4):
    for i in range(tries):
        try:
            req=urllib.request.Request(url,headers={'User-Agent':UA,'Referer':'https://wuwacalc.cn/'})
            return json.loads(urllib.request.urlopen(req,timeout=40).read())
        except Exception as e:
            time.sleep(1.5)
    return None
def work(it):
    code=it['share_code']; path=os.path.join(outdir, code+'.json')
    if os.path.exists(path) and os.path.getsize(path)>500: return code,'cached'
    d=get(f'https://wuwacalc.cn/api/schemes/{code}')
    if d and d.get('share_code'):
        json.dump(d,open(path,'w',encoding='utf-8'),ensure_ascii=False); return code,'ok'
    return code,'FAIL'
with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
    res=list(ex.map(work, items))
from collections import Counter
print(Counter(r[1] for r in res), 'total', len(res))
fails=[r[0] for r in res if r[1]=='FAIL']; print('fails',fails)
