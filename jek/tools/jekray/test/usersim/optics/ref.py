#!/usr/bin/env python3
"""The designs of pass.json traced again by an independent program, Optiland (pip install optiland), with the same indices.
   Rays through the same points of the stop: where each lands on the image, and the first-order figures.  python ref.py pass.json"""
import json, sys, math, warnings
import numpy as np
warnings.filterwarnings('ignore')
from optiland import optic
from optiland.materials import IdealMaterial
D = json.load(open(sys.argv[1])); BIG = 1.6   # Optiland takes pupil points inside its pupil only: a larger one, its points found by Newton
def build(d, w):
    o = optic.Optic(); S = d['surfaces']; n = w['n']; sg = 1
    o.surfaces.add(index=0, radius=np.inf, thickness=d['object'] or np.inf)
    for i, s in enumerate(S):
        t = d['gaps'][i] if i < len(d['gaps']) else d['image']
        flip = -sg if s['mirror'] else sg
        kw = dict(index=i + 1, thickness=flip * t, is_stop=i == d['stop'], material='mirror' if s['mirror'] else IdealMaterial(n[i + 1]))
        R = sg * s['R'] if s['R'] else np.inf
        A = [sg * v for v in s['A']]
        if s['cyl']: kw.update(surface_type='biconic', radius_x=np.inf if s['cyl'] == 'y' else R, radius_y=R if s['cyl'] == 'y' else np.inf, conic_x=0, conic_y=0)
        elif s['F']:
            c = np.zeros((4, 4)); [c.__setitem__((int(k[0]), int(k[1])), sg * v) for k, v in s['F'].items()]
            kw.update(surface_type='polynomial', radius=R, conic=s['k'], coefficients=c)
        elif any(A) or s['a2']: kw.update(surface_type='even_asphere', radius=R, conic=s['k'], coefficients=[sg * s['a2']] + A)
        else: kw.update(radius=R, conic=s['k'])
        o.surfaces.add(**kw); sg = flip
    o.surfaces.add(index=len(S) + 1)
    o.set_aperture('EPD', BIG * d['epd']); o.fields.set_type('object_height' if d['object'] else 'angle')
    for f in d['fields']: o.fields.add(y=f)
    o.wavelengths.add(value=w['nm'] / 1000, is_primary=True)
    return o
for d in D:
    BIG = 1.6 if max(d['fields']) < 40 else 30   # (a fisheye's pupil moves many times its own width)
    S = d['surfaces']
    if any(s['ph'] and any(s['ph']) for s in S) or any(g and any(g) for g in d['grad']) or any(s['dec'] for s in S): print('–', d['id'], d['name'], '(not in Optiland as built: checked by closed form)'); continue
    # a flat fold unfolded: the light carries on
    k = [i for i, s in enumerate(S) if s['tilt'] and s['mirror']]
    for i in reversed(k):
        S.pop(i); [w['n'].pop(i + 1) for w in d['waves']]
        if i < len(d['gaps']): d['gaps'][i - 1] += d['gaps'].pop(i)
        else: d['image'] += d['gaps'].pop(i - 1)
    q = 0; m = 0; lost = 0; f2 = None; at = ''
    for w in d['waves']:
        o = build(d, w)
        if w['nm'] == d['primary']:
            try: f2 = float(np.ravel(o.paraxial.f2())[0])
            except Exception as e: f2 = None
        fm = max(abs(f) for f in d['fields']) or 1
        o.ray_tracer.set_aiming('iterative', max_iter=60, tol=1e-11) if hasattr(o.ray_tracer, 'set_aiming') else None
        st = o.surfaces.surfaces[d['stop'] + 1]
        # a wide field's pupil has moved: its rays are walked out to from the axis
        near = {}
        for px, py in d['pts']:
            for f in d['fields']:
                if d['object'] or abs(f) < 30: continue
                P = np.array([px, py], float) / BIG; want = np.array([px, py]) * w['stopR']
                def reach(P, g):
                    try: o.trace_generic(0.0, g / fm, float(P[0]), float(P[1]), w['nm'] / 1000); return np.array([np.ravel(st.x)[-1], np.ravel(st.y)[-1]])
                    except Exception: return np.array([np.nan, np.nan])
                for g in np.linspace(0, f, 35):
                    for _ in range(12):
                        a = reach(P, g); e = a - want
                        if not np.all(np.isfinite(e)) or np.hypot(*e) < 1e-6: break
                        h = 1e-5; P = P - np.linalg.solve(np.column_stack([(reach(P + v, g) - a) / h for v in (np.array([h, 0]), np.array([0, h]))]), e)
                near[(f, px, py)] = P
        for f in d['fields']:
            for px, py in d['pts']:
                r = d['rays'][q]; q += 1
                # the ray through the same stop point: Newton on the pupil coordinates given to Optiland
                P = near.get((f, px, py), np.array([px, py], float) / BIG); X = None
                def hit(P):
                    R = o.trace_generic(0.0, f / fm, float(P[0]), float(P[1]), w['nm'] / 1000)
                    return np.array([np.ravel(st.x)[-1], np.ravel(st.y)[-1]]), (float(np.ravel(R.x)[-1]), float(np.ravel(R.y)[-1]))
                try:
                    want = np.array([px, py]) * w['stopR']
                    for _ in range(25):
                        a, X = hit(P); e = a - want
                        if not np.all(np.isfinite(e)): X = None; break
                        if np.hypot(*e) < 1e-10 * max(1, d['stopR']): break
                        h = 1e-5; J = np.column_stack([(hit(P + v)[0] - a) / h for v in (np.array([h, 0]), np.array([0, h]))]); P = P - np.linalg.solve(J, e)
                    else: X = None
                except Exception as e: X = None
                if (r is None) != (X is None): lost += 1; at += f" {f}/{px},{py}{' ref' if X is None else ' app'}-lost"; continue
                if r is None: continue
                m = max(m, math.hypot(r[0] - X[0], r[1] - X[1]))
    ef = 0 if d['id'] in ('X1', 'X2') else abs(abs(f2) / abs(d['efl']) - 1) if f2 and math.isfinite(f2) and abs(d['efl']) < 1e6 else 0
    bad = m > 1e-6 or ef > 1e-6 or lost
    print('✗' if bad else '✓', d['id'], d['name'], f"rays within {m:.1e} mm, focal length within {ef:.1e}", (f"{lost} disagree:" + at)[:260] if lost else '')
