# Telemetri tek .mat dosyası scipy ile açılmalı; her yapı alanı birim .mat dosyasındaki değişkenle aynı olmalı (t_tlm.js çıktısı).
import glob, os, sys, numpy as np, scipy.io
D = '/tmp/_mv_tlm/out/'
if not os.path.exists(D + 'kayit_tum.mat'): print('t_tlm.js çıktısı yok — atlandı'); sys.exit(0)
T = scipy.io.loadmat(D + 'kayit_tum.mat'); bad = 0; n = 0
# kamera videoları (MATView_video_<k>, _name, _sync) yapı değil: her video aynı adlı .mp4 dosyasıyla bayt bayt aynı olmalı
import re
vids = sorted(int(m.group(1)) for k in T for m in [re.match(r'^MATView_video_(\d+)$', k)] if m)
mp4 = {}
for f in glob.glob(D + '*.mp4'): mp4[os.path.getsize(f)] = open(f, 'rb').read()
for k in vids:
    b = bytes(T['MATView_video_%d' % k].astype(np.uint8).ravel()); n += 1
    nm = bytes(T['MATView_video_%d_name' % k].astype(np.uint8).ravel()).decode()
    if mp4.get(len(b)) != b: print('video farkı', k, nm); bad += 1
    sy = T.get('MATView_video_%d_sync' % k)
    if sy is not None and (sy.shape[1] != 2 or not np.all(np.diff(sy[:, 0]) >= 0)): print('video eşleme bozuk', k); bad += 1
if vids: print('video:', len(vids), 'mp4 ile karşılaştırıldı')
for u in [k for k in T if not k.startswith('__') and not k.startswith('MATView_video_')]:
    st = T[u][0, 0]; per = scipy.io.loadmat(D + u + '.mat')
    for f in st.dtype.names:
        if f == 't' or f.endswith('_t'): continue
        n += 1
        if f not in per or not np.array_equal(st[f], per[f], equal_nan=True): print('fark', u, f); bad += 1
    assert 't' in st.dtype.names, u + ': t yok'
print('scipy: ', n, 'alan karşılaştırıldı,', bad, 'fark'); sys.exit(1 if bad else 0)
