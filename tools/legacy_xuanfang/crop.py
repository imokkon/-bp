import cv2, sys, os
src, outdir = sys.argv[1], sys.argv[2]
os.makedirs(outdir, exist_ok=True)
cap = cv2.VideoCapture(src)
fps = cap.get(cv2.CAP_PROP_FPS)
for t in [int(x) for x in sys.argv[3].split(',')]:
    cap.set(cv2.CAP_PROP_POS_FRAMES, int(t*fps)+5)
    ok, fr = cap.read()
    if not ok: continue
    fr = cv2.resize(fr, None, fx=1.5, fy=1.5, interpolation=cv2.INTER_CUBIC)
    cv2.imwrite(os.path.join(outdir, f'crop_{t:03d}.jpg'), fr, [cv2.IMWRITE_JPEG_QUALITY, 90])
    print('ok',t,fr.shape)
