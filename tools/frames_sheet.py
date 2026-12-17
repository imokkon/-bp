import cv2, os, sys, numpy as np
bvid=sys.argv[1]; step=float(sys.argv[2]) if len(sys.argv)>2 else 2.0
thr=float(sys.argv[3]) if len(sys.argv)>3 else 8.0
vdir=os.path.join(r'E:/cc project/wuwa bp/videos', bvid)
fdir=os.path.join(vdir,'frames'); os.makedirs(fdir, exist_ok=True)
cap=cv2.VideoCapture(os.path.join(vdir,'video.m4s'))
fps=cap.get(cv2.CAP_PROP_FPS); n=int(cap.get(cv2.CAP_PROP_FRAME_COUNT)); dur=n/fps if fps else 0
print('fps',fps,'dur',round(dur,1))
prev=None; saved=[]; t=0.0
while t<dur:
    cap.set(cv2.CAP_PROP_POS_FRAMES, int(t*fps)); ok,fr=cap.read()
    if not ok: break
    small=cv2.resize(cv2.cvtColor(fr,cv2.COLOR_BGR2GRAY),(160,90)).astype(np.int16)
    if prev is None or np.mean(np.abs(small-prev))>thr:
        fn=os.path.join(fdir, f'f_{int((t)*10):05d}.jpg')
        cv2.imwrite(fn, fr, [cv2.IMWRITE_JPEG_QUALITY, 85]); saved.append((t,fn)); prev=small
    t+=step
print('saved frames',len(saved))
# contact sheets
per=12; cols=3; W,H=640,360
for s in range(0,len(saved),per):
    chunk=saved[s:s+per]; rows=(len(chunk)+cols-1)//cols
    sheet=np.zeros((rows*(H+26), cols*W, 3), dtype=np.uint8)
    for i,(tt,fn) in enumerate(chunk):
        img=cv2.resize(cv2.imread(fn),(W,H)); r,c=divmod(i,cols); y=r*(H+26)
        sheet[y:y+H,c*W:(c+1)*W]=img
        cv2.putText(sheet,f'{int(tt//60)}:{int(tt%60):02d}',(c*W+6,y+H+20),cv2.FONT_HERSHEY_SIMPLEX,0.65,(0,255,0),2)
    p=os.path.join(vdir,f'sheet_{s//per:02d}.jpg'); cv2.imwrite(p,sheet,[cv2.IMWRITE_JPEG_QUALITY,85]); print(p,sheet.shape)
