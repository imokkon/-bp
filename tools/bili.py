import urllib.request, urllib.parse, json, time, hashlib, http.cookiejar, sys
sys.stdout.reconfigure(encoding='utf-8')
UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
TAB=[46,47,18,2,53,8,23,32,15,50,10,31,58,3,45,35,27,43,5,49,33,9,42,19,29,28,14,39,12,38,41,13,37,48,7,16,24,55,40,61,26,17,0,1,60,51,30,4,22,25,54,21,56,59,6,63,57,62,11,36,20,34,44,52]
class Bili:
    def __init__(self, cache="E:/cc project/wuwa bp/raw/cookies.txt"):
        self.cache=cache
        self.cj=http.cookiejar.MozillaCookieJar()
        try:
            self.cj.load(cache, ignore_discard=True, ignore_expires=True)
        except Exception:
            pass
        self.op=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.cj))
        self.op.addheaders=[('User-Agent',UA),('Referer','https://www.bilibili.com/')]
        self.op.open('https://www.bilibili.com/',timeout=15).read()
        self.refresh()
    def refresh(self):
        nav=json.loads(self.op.open('https://api.bilibili.com/x/web-interface/nav',timeout=15).read())
        wbi=nav['data']['wbi_img']
        self.ik=wbi['img_url'].rsplit('/',1)[-1].split('.')[0]; self.sk=wbi['sub_url'].rsplit('/',1)[-1].split('.')[0]
        self.mixin=''.join((self.ik+self.sk)[i] for i in TAB)[:32]
    def get(self, path, params=None, ref='https://www.bilibili.com/', wbi=True):
        p=dict(params or {})
        if wbi:
            p['wts']=int(time.time()); q=urllib.parse.urlencode(sorted(p.items()))
            p['w_rid']=hashlib.md5((q+self.mixin).encode()).hexdigest()
        url='https://api.bilibili.com/x/'+path+'?'+urllib.parse.urlencode(sorted(p.items()))
        try:
            return json.loads(self.op.open(urllib.request.Request(url,headers={'Referer':ref}),timeout=25).read())
        except Exception as e:
            return {'code':-999,'message':str(e)}
    def getjson(self, url, ref='https://www.bilibili.com/', raw=False):
        try:
            r=self.op.open(urllib.request.Request(url,headers={'Referer':ref}),timeout=30).read()
            return r if raw else json.loads(r)
        except Exception as e:
            return {'code':-999,'message':str(e)}
    def save(self):
        try: self.cj.save(self.cache, ignore_discard=True, ignore_expires=True)
        except Exception: pass
