import cv2, sys, os
src, outdir = sys.argv[1], sys.argv[2]
os.makedirs(outdir, exist_ok=True)
cap = cv2.VideoCapture(src)
fps = cap.get(cv2.CAP_PROP_FPS); n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)); dur = n/fps if fps else 0
print('fps',fps,'frames',n,'dur',dur)
step = float(sys.argv[3]) if len(sys.argv)>3 else 4.0
t=0.0; i=0
while t < dur:
    cap.set(cv2.CAP_PROP_POS_MSEC, t*1000)
    ok, fr = cap.read()
    if ok:
        cv2.imwrite(os.path.join(outdir, f'f_{i:03d}_{int(t):03d}s.jpg'), fr, [cv2.IMWRITE_JPEG_QUALITY, 80])
        i+=1
    t += step
print('saved',i)
