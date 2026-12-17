import urllib.request, json, time, sys, os, concurrent.futures
sys.stdout.reconfigure(encoding='utf-8')
UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
outdir=r'E:/cc project/wuwa bp/raw/wuwacalc/wuwacalc_details'
codes=json.load(open(r'E:/cc project/wuwa bp/raw/wuwacalc/missing_codes.json'))
def get(url):
    for i in range(6):
        try:
            req=urllib.request.Request(url,headers={'User-Agent':UA,'Referer':'https://wuwacalc.cn/'})
            return json.loads(urllib.request.urlopen(req,timeout=90).read())
        except Exception as e:
            time.sleep(3)
    return None
def work(code):
    path=os.path.join(outdir,code+'.json')
    if os.path.exists(path) and os.path.getsize(path)>5000: return code,'cached'
    d=get(f'https://wuwacalc.cn/api/schemes/{code}')
    if d and d.get('share_code'):
        json.dump(d,open(path,'w',encoding='utf-8'),ensure_ascii=False); return code,'ok'
    return code,'FAIL'
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as ex:
    res=list(ex.map(work,codes))
from collections import Counter
print(Counter(r[1] for r in res)); print('fails',[r[0] for r in res if r[1]=='FAIL'])
