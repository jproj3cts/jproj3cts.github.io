"""Three feedback loops through the light, worked out from their transfer functions alone.

A servo (a PID) reads a photodiode and drives a laser; the loop is the product of the servo's own
response C(s), the drive's, the light's and the photodiode's. Each case here is solved from those
transfer functions with nothing of JEKray's in it: the closed loop in time by integrating its
differential equations (scipy's solve_ivp), and in frequency by L(s) = C(s) P(s) (Franklin, Powell &
Emami-Naeini, Feedback Control of Dynamic Systems, ch. 3, 4 and 6; Bechhoefer, Rev. Mod. Phys. 77,
783 (2005)).

1. pi: a PI servo round a known first-order plant. A 1 mW laser whose power follows its modulation
   input by 100% a volt, onto a photodiode of 1 A/W and 1000 V/A whose amplifier is a single pole at
   1 kHz: P(s) = 1 V/V / (1 + s / 2 pi 1 kHz). The servo (sign -1, setpoint 0.5 V, kp = 1,
   ki = 2000 /s) is switched on at t = 0 with the photodiode settled at 1 V. Its error, sp - y, against
   time; the closed loop's -3 dB bandwidth (|T| = |L / (1 + L)| = 1/sqrt 2); and a 200 Hz disturbance
   added to the laser's drive, whose swing on the error the loop cuts by |1 / (1 + L)|.

2. pdh: a Pound-Drever-Hall lock. The cavity and modulation of pdh_black.py (250 mm, 99% and 99.9%,
   20 MHz, beta = 1.08, 1 mW), the light reflected onto the photodiode by a 50% pick-off on the way in
   and out (so a quarter of Black's power), mixed with a 1 V 20 MHz sine (the mixer's output half the
   product of the amplitudes), through a 1 MHz single pole, into an integrator (ki = 1e5 /s) that
   tunes the laser by 1 MHz a volt. The error signal's slope D on resonance is Black's quadrature
   beat's (T1im of pdh_black.json, all sideband orders), D = -(1/2) (1/4) dT1im/dpsi * 2 pi / FSR,
   in volts a hertz (1 V a mW of beat). Between the laser's frequency and the reflected beat the
   cavity's stored field is a single pole at half its linewidth (Black, section V; Fritschel et al.,
   Appl. Opt. 37, 6734 (1998)). White frequency noise put on the laser's drive (1 mV/sqrt(Hz), 3 kHz
   wide) leaves a residual frequency error of spectrum S_nu |1 / (1 + L)|^2, and an error signal of
   spectrum |D H_cav H_lpf|^2 S_nu |1 / (1 + L)|^2.

3. osc: a loop with its gain past its margin. The plant of case 1 with a second-order Butterworth
   low-pass at 1 kHz after the photodiode, under proportional gain alone (sign -1, the output held to
   -0.5 +/- 0.1 V). The phase reaches -180 degrees at f180, where the loop's gain is |P(f180)| kp: it
   rings for kp below 1 / |P(f180)| and oscillates above it. At kp = 10 the output swings between its
   limits; the frequency of that oscillation, from the loop integrated in time with its output's
   limits, and f180, which the describing function of a saturation (a real gain) puts it at.

    python servo_loops.py        (needs ../ref/pdh-black.json beside it)
"""
import json, math, os
import numpy as np
from scipy.integrate import solve_ivp

HERE = os.path.dirname(os.path.abspath(__file__))
out = {}
W = lambda f: 2 * math.pi * f

# ---------- 1. a PI loop round a first-order plant ----------
K, fp, sp, kp, ki, sign = 1.0, 1000.0, 0.5, 1.0, 2000.0, -1.0
wp = W(fp)
P = lambda s: K / (1 + s / wp)
C = lambda s: -sign * (kp + ki / s)          # the loop's sign taken round: y rises with u, so -sign
L = lambda s: C(s) * P(s)


def pi_rhs(t, z):
    y, I = z
    e = sign * (y - sp)                      # the servo's error, sign (in - setpoint)
    u = kp * e + ki * I
    return [wp * (1 + K * u - y), e]


t = np.linspace(0, 0.01, 2001)
sol = solve_ivp(pi_rhs, (0, 0.01), [1.0, 0.0], t_eval=t, rtol=1e-11, atol=1e-13, method='DOP853')
err = sign * (sol.y[0] - sp)
fs = np.logspace(0, 5, 200001)
T = np.abs(L(1j * W(fs)) / (1 + L(1j * W(fs))))
i3 = np.argmax(T < 1 / math.sqrt(2))
f3 = fs[i3 - 1] + (fs[i3] - fs[i3 - 1]) * (T[i3 - 1] - 1 / math.sqrt(2)) / (T[i3 - 1] - T[i3])
Lm = np.abs(L(1j * W(fs)))
iu = np.argmax(Lm < 1)
fu = fs[iu]
fd, dA = 200.0, 0.05
Sd = 1 / (1 + L(1j * W(fd)))
out['pi'] = {'K': K, 'fp_Hz': fp, 'sp': sp, 'kp': kp, 'ki': ki, 'sign': sign, 't': t.tolist(), 'e': err.tolist(),
             'f3dB_Hz': f3, 'fu_Hz': fu, 'pm_deg': 180 + math.degrees(np.angle(L(1j * W(fu)))),
             'dist_Hz': fd, 'dist_V': dA, 'S_abs': abs(Sd), 'open_swing_V': dA * abs(P(1j * W(fd))), 'closed_swing_V': dA * abs(P(1j * W(fd)) * Sd)}

# ---------- 2. a PDH lock ----------
B = json.load(open(os.path.join(HERE, '..', 'ref', 'pdh-black.json')))
case = next(c for c in B['cases'] if abs(c['beta'] - 1.08) < 1e-9)
eps, T1im = np.array(B['eps']), np.array(case['T1im'])
near = np.abs(eps) <= 2.05e-4
slope = np.polyfit(eps[near], T1im[near], 1)[0]                    # mW of beat a radian of round trip
FSR = 299792458e3 / (2 * B['L_mm'])
r = math.sqrt(math.sqrt(B['R1']) ** 2 * math.sqrt(B['R2']) ** 2)   # r1 r2
finesse = math.pi * math.sqrt(r) / (1 - r)
lw = FSR / finesse
D = -0.5 * 0.25 * slope * 2 * math.pi / FSR                        # V of error a Hz of laser frequency
fmk, kiP, flp, fcav, fbw = 1e6, 1e5, 1e6, lw / 2, 1e7
nz_psd, nz_bw = 1e-3, 3e3                                          # V/sqrt(Hz) on the drive, its band
Hc = lambda f: 1 / (1 + 1j * f / fcav)
Hl = lambda f: 1 / (1 + 1j * f / flp)
Hs = lambda f: 1 / (1 + 1j * f / fbw)
Lp = lambda f: abs(D) * fmk * (kiP / (1j * W(f))) * Hc(f) * Hl(f) * Hs(f)
fg = np.linspace(0, nz_bw, 300001)[1:]
Snu = (nz_psd * fmk) ** 2
res = Snu / np.abs(1 + Lp(fg)) ** 2
nu_rms = math.sqrt(np.trapezoid(res, fg))
e_rms = math.sqrt(np.trapezoid(res * np.abs(D * Hc(fg) * Hl(fg)) ** 2, fg))
fgu = np.logspace(2, 6, 400001)
iu = np.argmax(np.abs(Lp(fgu)) < 1)
# where its phase reaches -180 degrees (the integrator's -90 and the three poles' lags, which rise with f), and the gain
# margin there
ph = lambda f: -90 - math.degrees(math.atan(f / fcav) + math.atan(f / flp) + math.atan(f / fbw))
lo, hi = 1e3, 1e8
for _ in range(200):
    mid = math.sqrt(lo * hi)
    lo, hi = (mid, hi) if ph(mid) > -180 else (lo, mid)
f180p = math.sqrt(lo * hi)
out['pdh'] = {'beta': 1.08, 'T1im_slope_mW_per_rad': slope, 'FSR_Hz': FSR, 'finesse': finesse, 'linewidth_Hz': lw, 'D_V_per_Hz': D,
              'fmk_Hz_per_V': fmk, 'ki': kiP, 'lpf_Hz': flp, 'cav_pole_Hz': fcav, 'servo_bw_Hz': fbw, 'noise_V_rtHz': nz_psd, 'noise_bw_Hz': nz_bw,
              'fu_Hz': fgu[iu], 'nu_open_rms_Hz': nz_psd * fmk * math.sqrt(nz_bw), 'nu_rms_Hz': nu_rms, 'e_rms_V': e_rms,
              'f180_Hz': f180p, 'gm': 1 / abs(Lp(f180p)), 'L_0p01_abs': abs(Lp(0.01))}

# ---------- 3. past the margin ----------
fl, voff, vlo, vhi = 1000.0, -0.5, -0.6, -0.4
wl = W(fl)
Pb = lambda s: K / (1 + s / wp) / (s * s / wl ** 2 + math.sqrt(2) * s / wl + 1)
fo = np.logspace(2, 4, 400001)
ph = np.unwrap(np.angle(Pb(1j * W(fo))))
i = np.argmax(ph <= -math.pi)
f180 = fo[i - 1] + (fo[i] - fo[i - 1]) * (ph[i - 1] + math.pi) / (ph[i - 1] - ph[i])
kcrit = 1 / abs(Pb(1j * W(f180)))


def osc_rhs(t, z, kpo):
    y, a, b = z                                            # the photodiode's pole, the filter's two states
    e = sign * (b - sp)
    u = min(vhi, max(vlo, voff + kpo * e))
    return [wp * (1 + K * u - y), wl ** 2 * (y - b) - math.sqrt(2) * wl * a, a]


def osc_run(kpo, tend=0.03):
    # y the photodiode; the filter b'' = wl^2 (y - b) - sqrt 2 wl b', as a = b', b; started off by a little
    z0 = [0.5, 0.0, 0.5 + 1e-3]
    s = solve_ivp(lambda t, z: osc_rhs(t, z, kpo), (0, tend), z0, max_step=2e-6, rtol=1e-10, atol=1e-12, method='DOP853', dense_output=True)
    tt = np.linspace(tend / 2, tend, 200001)
    b = s.sol(tt)[2]
    u = np.clip(voff + kpo * sign * (b - sp), vlo, vhi)
    m = u.mean()
    up = np.where((u[:-1] < m) & (u[1:] >= m))[0]
    tc = tt[up] + (m - u[up]) / (u[up + 1] - u[up]) * (tt[1] - tt[0])
    return (len(tc) - 1) / (tc[-1] - tc[0]), (u.max() - u.min()) / 2


f_lc, amp_lc = osc_run(10.0)
out['osc'] = {'K': K, 'fp_Hz': fp, 'lpf_Hz': fl, 'lpf_order': 2, 'sp': sp, 'sign': sign, 'voff': voff, 'vmin': vlo, 'vmax': vhi,
              'f180_Hz': f180, 'kcrit': kcrit, 'kp': 10.0, 'f_osc_Hz': f_lc, 'amp_V': amp_lc, 'kp_stable': 0.8 * kcrit}

json.dump(out, open(os.path.join(HERE, '..', 'ref', 'servo-loops.json'), 'w'), indent=1)
print('pi: f3dB %.3f Hz, fu %.3f Hz, |S(200 Hz)| %.5f' % (f3, fu, abs(Sd)))
print('pdh: D %.4e V/Hz, lw %.1f Hz, fu %.1f Hz, nu rms %.1f Hz (open %.1f), e rms %.4e V, f180 %.1f Hz, gm %.3f, |L(0.01 Hz)| %.4e' % (D, lw, fgu[iu], nu_rms, out['pdh']['nu_open_rms_Hz'], e_rms, f180p, 1 / abs(Lp(f180p)), abs(Lp(0.01))))
print('osc: f180 %.3f Hz, kcrit %.4f, limit cycle %.3f Hz amp %.4f' % (f180, kcrit, f_lc, amp_lc))
