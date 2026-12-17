import sys, os, wave, subprocess, numpy as np, imageio_ffmpeg
sys.stdout.reconfigure(encoding='utf-8')
bvid=sys.argv[1]; size=sys.argv[2] if len(sys.argv)>2 else 'small'
vdir=os.path.join(r'E:/cc project/wuwa bp/videos', bvid)
wav=os.path.join(vdir,'audio.wav'); out=os.path.join(vdir,'transcript.txt')
if not os.path.exists(wav):
    ff=imageio_ffmpeg.get_ffmpeg_exe()
    subprocess.run([ff,'-y','-i',os.path.join(vdir,'audio.m4s'),'-vn','-ac','1','-ar','16000','-f','wav',wav],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
w=wave.open(wav,'rb'); x=np.frombuffer(w.readframes(w.getnframes()),dtype=np.int16).astype(np.float32)/32768.0
import whisper
model=whisper.load_model(size,device='cpu')
r=model.transcribe(x,language='zh',fp16=False,initial_prompt='以下是鸣潮伤害计算与配队数据视频，包含DPS、矩阵、BUFF、链、配置、队伍名等词。')
open(out,'w',encoding='utf-8').write('\n'.join(f"[{s['start']:.0f}-{s['end']:.0f}] {s['text']}" for s in r['segments']))
print('done',out)
