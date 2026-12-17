import cv2, glob, os, sys, numpy as np
fdir, outdir = sys.argv[1], sys.argv[2]
files = sorted(glob.glob(os.path.join(fdir,'*.jpg')))
per, cols = 12, 3
for s in range(0, len(files), per):
    chunk = files[s:s+per]
    rows = (len(chunk)+cols-1)//cols
    W,H = 480, 270
    sheet = np.zeros((rows*(H+24), cols*W, 3), dtype=np.uint8)
    for i,f in enumerate(chunk):
        img = cv2.imread(f); img = cv2.resize(img,(W,H))
        r,c = divmod(i, cols)
        y = r*(H+24)
        sheet[y:y+H, c*W:(c+1)*W] = img
        label = os.path.basename(f).split('_')[-1].replace('.jpg','')
        cv2.putText(sheet, label, (c*W+6, y+H+18), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0,255,0), 2)
    p = os.path.join(outdir, f'sheet_{s//per}.jpg')
    cv2.imwrite(p, sheet, [cv2.IMWRITE_JPEG_QUALITY, 82]); print(p, sheet.shape)
