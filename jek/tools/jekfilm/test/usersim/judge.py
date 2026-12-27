#!/usr/bin/env python3
"""A coating judged without the app's code: interface-and-propagation matrices with a complex Snell's law, the glasses' published
Sellmeier coefficients typed in here, the metals' published tables (read from core/metals.js as data).
  judge.py <visit folder | file.coat>        what the coating left there does, over its band and at its angles
  judge.py <...> --at 550,45,p [--at ...]    R, T and A there
  judge.py <...> --mc 2 [--kind abs] [--runs 4000]   its own Monte Carlo of thickness errors
  judge.py --check                           the figures the tasks quote"""
import json, os, re, subprocess, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
G = {'N-BK7': [1.03961212, .231792344, 1.01046945, .00600069867, .0200179144, 103.560653], 'Fused silica': [.6961663, .4079426, .8974794, .0684043**2, .1162414**2, 9.896161**2],
     'N-SF11': [1.73759695, .313747346, 1.89878101, .013188707, .0623068142, 155.23629], 'N-LAK22': [1.14229781, .535138441, 1.04088385, .00585778594, .0198546147, 100.834017],
     'Silicon': [10.6684293, .0030434748, 1.54133408, .301516485**2, 1.13475115**2, 1104**2]}
NODE = lambda js: json.loads(subprocess.check_output(['node', '--input-type=module', '-e', js], cwd=HERE))
MET = {}
def metal(m, nm):
    if not MET: MET.update(NODE("import {METAL_NK as m} from '../../../shared/core/metals.js'; console.log(JSON.stringify(m))"))
    t = MET[m]; return complex(np.interp(nm, t['nm'], t['n']), np.interp(nm, t['nm'], t['k']))
FILM = {}
def film(L, nm):   # a published film (layer mat: a name) or a table of the file's own, both n and k; else its one index
    m = L.get('mat')
    if not m: return L['n']
    if isinstance(m, str) and not FILM: FILM.update(NODE("import {FILM_MATS as m} from '../../../shared/core/film-mats.js'; console.log(JSON.stringify(m))"))
    t = FILM[m] if isinstance(m, str) else m; return complex(np.interp(nm, t['nm'], t['n']), np.interp(nm, t['nm'], t['k']) if t.get('k') else 0)
def glass(sub, nm):
    if 'n' in sub: return sub['n']
    g = sub['glass']
    if g in G: c, l2 = G[g], (nm / 1000) ** 2; return float(np.sqrt(1 + sum(c[i] * l2 / (l2 - c[i + 3]) for i in range(3))))
    return NODE("import {subIndex as f} from '../../../shared/core/film.js'; console.log(f({glass:%s},%r))" % (json.dumps(g), float(nm)))   # (not typed in here: the app's own)
def rt(n0, ns, layers, nm, deg, pol):
    n = np.array([n0] + [metal(L['metal'], nm) if L.get('metal') else film(L, nm) for L in layers] + [ns], complex)
    kx = n0 * np.sin(np.radians(deg)); kz = np.sqrt(n * n - kx * kx + 0j); kz = np.where(kz.imag < -1e-14, -kz, kz)
    q = kz if pol == 's' else kz / n ** 2; M = np.eye(2, dtype=complex)
    for j in range(len(n) - 1):
        r, t = (q[j] - q[j + 1]) / (q[j] + q[j + 1]), 2 * q[j] / (q[j] + q[j + 1]); M = M @ (np.array([[1, r], [r, 1]]) / t)
        if j < len(layers): p = 2j * np.pi / nm * kz[j + 1] * layers[j]['d']; M = M @ np.diag([np.exp(-p), np.exp(p)])
    return abs(M[1, 0] / M[0, 0]) ** 2, q[-1].real / q[0].real / abs(M[0, 0]) ** 2
def RT(f, nm, deg, pol, disp=True, layers=None):
    s = f['spec']; ns = glass(s['sub'], nm if disp else s['design']); ps = 'sp' if pol == 'avg' else pol
    v = [rt(s['n0'], ns, f['layers'] if layers is None else layers, nm, deg, p) for p in ps]; return tuple(np.mean(v, axis=0))
def load(p):
    if os.path.isdir(p):
        for url, st in json.load(open(os.path.join(p, 'sealed', 'storage.json'))).items():
            if st.get('jek-film-v1'): return json.loads(st['jek-film-v1'])
        sys.exit('no coating left in the browser')
    return json.load(open(p, encoding='utf-8-sig'))
def check():
    pc = lambda v: f'{100 * v:.4f}'; gl = lambda g, nm: glass({'glass': g}, nm); q = lambda n, nm: {'n': n, 'd': nm / 4 / n}
    print('A2 V-coat preset on silica', pc(rt(1, gl('Fused silica', 1064), [q(1.38, 1064), q(1.70, 1064)], 1064, 0, 's')[0]), 'bare', pc(rt(1, gl('Fused silica', 1064), [], 1064, 0, 's')[0]))
    b = gl('N-BK7', 587.6); print('A4 bare BK7', round(b, 4), *[pc(rt(1, b, [], 587.6, a, p)[0]) for a, p in ((0, 's'), (60, 's'), (60, 'p'))])
    for g in ('N-BK7', 'N-SF11'): n = gl(g, 633); print('B1', g, round(n, 4), pc(rt(1, n, [q(1.38, 633)], 633, 0, 's')[0]), 'bare', pc(rt(1, n, [], 633, 0, 's')[0]))
    n = gl('Fused silica', 780)
    for p in range(8, 12): print('B2 layers', 2 * p + 1, pc(rt(1, n, [q(1.46 if i % 2 else 2.10, 780) for i in range(2 * p + 1)], 780, 0, 's')[0]))
    print('B5', *[round(float(np.degrees(np.arctan(gl(g, nm)))), 2) for g, nm in (('N-BK7', 589), ('Silicon', 1550))], 'n', round(gl('Silicon', 1550), 4))
    print('B6 Ge 4.003', pc(rt(1, 4.003, [], 10600, 0, 's')[0]), pc(rt(1, 4.003, [q(2.2, 10600)], 10600, 0, 's')[0]))
    print('B7', pc(rt(1.33, 1.74, [], 850, 0, 's')[0]), rt(1.33, 1.74, [q(1.52, 850)], 850, 0, 's')[0])
    print('B8', *[f'{m} R {pc(rt(1, 1.515, [{"metal": m, "d": 100}], 633, 0, "s")[0])}' for m in ('Ag', 'Al', 'Au')], 'Ag 10 nm R, T', *[pc(v) for v in rt(1, 1.515, [{'metal': 'Ag', 'd': 10}], 633, 0, 's')])
    print('B10 20 deg s, p: R, T', *[pc(v) for p in 'sp' for v in rt(1.52, 1, [{'n': 2.1, 'd': 60}, {'n': 1.38, 'd': 95}], 550, 20, p)])
if __name__ == '__main__':
    a = sys.argv[1:]
    if a[0] == '--check': check(); sys.exit()
    f = load(a[0]); s = f['spec']; opt = lambda k, d=None: a[a.index(k) + 1] if k in a else d
    print(f['name'], '|', json.dumps(s)); print(len(f['layers']), 'layers:', ', '.join(f"{L.get('metal') or L['n']} {L['d']:.2f}" for L in f['layers'])); print('make', json.dumps(f.get('make')))
    for i, x in enumerate(a):
        if x == '--at': nm, dg, p = a[i + 1].split(','); R, T = RT(f, float(nm), float(dg), p); print(f'{nm} nm, {dg}°, {p}: R {100 * R:.4f} T {100 * T:.4f} A {100 * (1 - R - T):.4f} %')
    nms = np.linspace(s['lo'], s['hi'], 121)
    for disp in (False, True):
        for dg in sorted({s['theta0'], s['theta']}):
            v = 100 * np.array([RT(f, x, dg, s['pol'], disp) for x in nms]); print(('glass index at each wavelength' if disp else 'glass index at λ₀').ljust(31), f'{dg}°  R mean {v[:, 0].mean():.4f} max {v[:, 0].max():.4f} min {v[:, 0].min():.4f}  T mean {v[:, 1].mean():.4f} min {v[:, 1].min():.4f}')
    if s['theta'] > s['theta0']: v = [(100 * RT(f, x, y, s['pol'])[0], round(float(x)), round(float(y), 1)) for x in nms[::3] for y in np.linspace(s['theta0'], s['theta'], 21)]; print('anywhere in the band and the angles: largest', max(v), 'smallest', min(v))
    if '--mc' in a:
        sg, rel, rng = float(opt('--mc')), opt('--kind', 'rel') == 'rel', np.random.default_rng(7); M = []
        for _ in range(int(opt('--runs', 600))):
            L = [{**x, 'd': max(0, x['d'] * (1 + sg / 100 * rng.normal()) if rel else x['d'] + sg * rng.normal())} for x in f['layers']]; ns = glass(s['sub'], s['design']); ps = 'sp' if s['theta0'] and s['pol'] == 'avg' else 's' if s['pol'] == 'avg' else s['pol']
            v = [100 * np.mean([rt(s['n0'], ns, L, x, s['theta0'], p)[0] for p in ps]) for x in nms[::3]]; M.append((np.mean(v), max(v), min(v)))
        M = np.array(M); print('R mean, max, min over the band; the 10th, 50th and 90th percentiles of the runs:'); print(np.percentile(M, [10, 50, 90], axis=0).T.round(4))
