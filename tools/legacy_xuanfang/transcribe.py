import sys, os, wave, numpy as np
sys.stdout.reconfigure(encoding='utf-8')
wav, out, size = sys.argv[1], sys.argv[2], sys.argv[3]
w = wave.open(wav,'rb'); assert w.getframerate()==16000 and w.getnchannels()==1
x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32)/32768.0
import whisper
model = whisper.load_model(size, device='cpu')
r = model.transcribe(x, language='zh', fp16=False, initial_prompt='以下是关于鸣潮玄方杯赛事规则的解说，包含BP、ban、pick、八强、赛制等词。')
open(out,'w',encoding='utf-8').write(r['text'])
segs = '\n'.join(f"[{s['start']:.0f}-{s['end']:.0f}] {s['text']}" for s in r['segments'])
open(out+'.segments.txt','w',encoding='utf-8').write(segs)
print('done', len(r['text']))
