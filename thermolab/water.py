"""Water and steam properties: IAPWS-IF97 (industrial formulation), the standard behind steam tables.

Implemented regions (enough for a piston-cylinder below the critical pressure):
    region 1  compressed liquid        T 273.15-623.15 K, p up to 100 MPa
    region 2  superheated vapour       T up to 1073.15 K, p up to 16.529 MPa (below the B23 line for every T)
    region 4  saturation line          psat(T), Tsat(p)
Units here are SI: T [K], P [Pa], v [m^3/kg], u/h [J/kg], s [J/(kg K)].
u = h = s = 0 for saturated liquid at the triple point (273.16 K), as in the textbook steam tables.

Public functions
    psat(T), Tsat(P)
    liquid(T, P) / vapor(T, P)   -> (v, u, h, s)
    sat(T)                       -> dict(P, vf, vg, uf, ug, hf, hg, sf, sg)
    state_Pv(P, v)               -> dict(T, u, h, s, q, phase)   (state from pressure and specific volume)
    state_PT(P, T)               -> same (given pressure and temperature)
    state_Th(P, h)               -> same (given pressure and enthalpy)
    state_Tv(T, v)               -> dict(P, u, h, s, q, phase)   (state from temperature and specific volume)
phase codes: 0 compressed liquid, 1 saturated liquid, 2 liquid-vapour mixture, 3 saturated vapour, 4 superheated vapour
"""
import math

import numpy as np
from scipy.optimize import brentq

R = 461.526          # specific gas constant [J/(kg K)]
TC, PC = 647.096, 22.064e6
T_TRIPLE = 273.16
T_MAX_VAPOR = 1073.15
P_MAX = 16.0e6        # model limit (region 2 / region 1 validity below the critical point)
PHASE_NAMES = ["compressed liquid", "saturated liquid", "liquid-vapor mixture", "saturated vapor", "superheated vapor"]
SHORT_PHASE = ["COMPRESSED LIQUID", "SATURATED LIQUID", "L-V MIXTURE", "SATURATED VAPOR", "SUPERHEATED VAPOR"]
CPHASE, SATLIQ, MIXTURE, SATVAP, SUPERHEAT = 0, 1, 2, 3, 4

# ---------------------------------------------------------------- region 1
_I1 = np.array([0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 8, 8, 21, 23, 29, 30, 31, 32], float)
_J1 = np.array([-2, -1, 0, 1, 2, 3, 4, 5, -9, -7, -1, 0, 1, 3, -3, 0, 1, 3, 17, -4, 0, 6, -5, -2, 10, -8, -11, -6,
                -29, -31, -38, -39, -40, -41], float)
_N1 = np.array([
    0.14632971213167, -0.84548187169114, -0.37563603672040e1, 0.33855169168385e1, -0.95791963387872,
    0.15772038513228, -0.16616417199501e-1, 0.81214629983568e-3, 0.28319080123804e-3, -0.60706301565874e-3,
    -0.18990068218419e-1, -0.32529748770505e-1, -0.21841717175414e-1, -0.52838357969930e-4,
    -0.47184321073267e-3, -0.30001780793026e-3, 0.47661393906987e-4, -0.44141845330846e-5,
    -0.72694996297594e-15, -0.31679644845054e-4, -0.28270797985312e-5, -0.85205128120103e-9,
    -0.22425281908000e-5, -0.65171222895601e-6, -0.14341729937924e-12, -0.40516996860117e-6,
    -0.12734301741641e-8, -0.17424871230634e-9, -0.68762131295531e-18, 0.14478307828521e-19,
    0.26335781662795e-22, -0.11947622640071e-22, 0.18228094581404e-23, -0.93537087292458e-25])

# ---------------------------------------------------------------- region 2
_J0 = np.array([0, 1, -5, -4, -3, -2, -1, 2, 3], float)
_N0 = np.array([-0.96927686500217e1, 0.10086655968018e2, -0.56087911283020e-2, 0.71452738081455e-1,
                -0.40710498223928, 0.14240819171444e1, -0.43839511319450e1, -0.28408632460772,
                0.21268463753307e-1])
_I2 = np.array([1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4, 5, 6, 6, 6, 7, 7, 7, 8, 8, 9, 10, 10, 10,
                16, 16, 18, 20, 20, 20, 21, 22, 23, 24, 24, 24], float)
_J2 = np.array([0, 1, 2, 3, 6, 1, 2, 4, 7, 36, 0, 1, 3, 6, 35, 1, 2, 3, 7, 3, 16, 35, 0, 11, 25, 8, 36, 13, 4, 10,
                14, 29, 50, 57, 20, 35, 48, 21, 53, 39, 26, 40, 58], float)
_N2 = np.array([
    -0.17731742473213e-2, -0.17834862292358e-1, -0.45996013696365e-1, -0.57581259083432e-1, -0.50325278727930e-1,
    -0.33032641670203e-4, -0.18948987516315e-3, -0.39392777243355e-2, -0.43797295650573e-1, -0.26674547914087e-4,
    0.20481737692309e-7, 0.43870667284435e-6, -0.32277677238570e-4, -0.15033924542148e-2, -0.40668253562649e-1,
    -0.78847309559367e-9, 0.12790717852285e-7, 0.48225372718507e-6, 0.22922076337661e-5, -0.16714766451061e-10,
    -0.21171472321355e-2, -0.23895741934104e2, -0.59059564324270e-17, -0.12621808899101e-5, -0.38946842435739e-1,
    0.11256211360459e-10, -0.82311340897998e1, 0.19809712802088e-7, 0.10406965210174e-18, -0.10234747095929e-12,
    -0.10018179379511e-8, -0.80882908646985e-10, 0.10693031879409, -0.33662250574171, 0.89185845355421e-24,
    0.30629316876232e-12, -0.42002467698208e-5, -0.59056029685639e-25, 0.37826947613457e-5,
    -0.12768608934681e-14, 0.73087610595061e-28, 0.55414715350778e-16, -0.94369707241210e-6])

# ---------------------------------------------------------------- region 4
_N4 = [0.11670521452767e4, -0.72421316703206e6, -0.17073846940092e2, 0.12020824702470e5, -0.32325550322333e7,
       0.14915108613530e2, -0.48232657361591e4, 0.40511340542057e6, -0.23855557567849, 0.65017534844798e3]


def psat(T):
    """Saturation pressure [Pa] at T [K] (IF97 region 4)."""
    n = _N4
    th = T + n[8] / (T - n[9])
    A = th * th + n[0] * th + n[1]
    B = n[2] * th * th + n[3] * th + n[4]
    C = n[5] * th * th + n[6] * th + n[7]
    return 1e6 * (2 * C / (-B + math.sqrt(B * B - 4 * A * C))) ** 4


def Tsat(P):
    """Saturation temperature [K] at P [Pa] (IF97 backward equation, refined by one Newton step)."""
    n = _N4
    beta = (P / 1e6) ** 0.25
    E = beta * beta + n[2] * beta + n[5]
    F = n[0] * beta * beta + n[3] * beta + n[6]
    G = n[1] * beta * beta + n[4] * beta + n[7]
    D = 2 * G / (-F - math.sqrt(F * F - 4 * E * G))
    T = 0.5 * (n[9] + D - math.sqrt((n[9] + D) ** 2 - 4 * (n[8] + n[9] * D)))
    for _ in range(3):                                    # polish to machine precision
        f = psat(T) - P
        dT = 1e-5 * T
        d = (psat(T + dT) - psat(T - dT)) / (2 * dT)
        T -= f / d
    return T


# ---------------------------------------------------------------- single-phase regions
def liquid(T, P):
    """Region 1 -> (v, u, h, s)."""
    pi, tau = P / 16.53e6, 1386.0 / T
    a, b = 7.1 - pi, tau - 1.222
    gam = float(np.sum(_N1 * a ** _I1 * b ** _J1))
    gp = float(-np.sum(_N1 * _I1 * a ** (_I1 - 1) * b ** _J1))
    gt = float(np.sum(_N1 * a ** _I1 * _J1 * b ** (_J1 - 1)))
    v = R * T / P * pi * gp
    h = R * T * tau * gt
    return v, h - P * v, h, R * (tau * gt - gam)


def vapor(T, P):
    """Region 2 -> (v, u, h, s)."""
    pi, tau = P / 1e6, 540.0 / T
    b = tau - 0.5
    g0 = math.log(pi) + float(np.sum(_N0 * tau ** _J0))
    g0t = float(np.sum(_N0 * _J0 * tau ** (_J0 - 1)))
    pw = pi ** _I2
    gr = float(np.sum(_N2 * pw * b ** _J2))
    grp = float(np.sum(_N2 * _I2 * pi ** (_I2 - 1) * b ** _J2))
    grt = float(np.sum(_N2 * pw * _J2 * b ** (_J2 - 1)))
    v = R * T / P * pi * (1.0 / pi + grp)
    h = R * T * tau * (g0t + grt)
    s = R * (tau * (g0t + grt) - (g0 + gr))
    return v, h - P * v, h, s


def sat(T):
    """Saturated-liquid and saturated-vapour properties at T."""
    P = psat(T)
    vf, uf, hf, sf = liquid(T, P)
    vg, ug, hg, sg = vapor(T, P)
    return dict(P=P, vf=vf, vg=vg, uf=uf, ug=ug, hf=hf, hg=hg, sf=sf, sg=sg)


def sat_P(P):
    return sat(Tsat(P))


# ---------------------------------------------------------------- state functions
_EPS = 1e-9


def _classify_q(q):
    if q <= _EPS:
        return SATLIQ
    if q >= 1 - _EPS:
        return SATVAP
    return MIXTURE


def state_PT(P, T):
    """State at pressure P and temperature T (liquid or vapour; exactly on the saturation line it is saturated liquid)."""
    Ts = Tsat(P)
    if T < Ts - 1e-9:
        v, u, h, s = liquid(T, P)
        return dict(T=T, P=P, v=v, u=u, h=h, s=s, q=0.0, phase=CPHASE)
    v, u, h, s = vapor(max(T, Ts), P)
    if T <= Ts + 1e-9:                     # on the saturation line: a pure vapour state is ambiguous; call it saturated vapor
        return dict(T=Ts, P=P, v=v, u=u, h=h, s=s, q=1.0, phase=SATVAP)
    return dict(T=T, P=P, v=v, u=u, h=h, s=s, q=1.0, phase=SUPERHEAT)


def _from_mix(P, Ts, q):
    f = sat(Ts)
    v = f["vf"] + q * (f["vg"] - f["vf"])
    u = f["uf"] + q * (f["ug"] - f["uf"])
    h = f["hf"] + q * (f["hg"] - f["hf"])
    s = f["sf"] + q * (f["sg"] - f["sf"])
    return dict(T=Ts, P=P, v=v, u=u, h=h, s=s, q=q, phase=_classify_q(q))


def state_Pq(P, q):
    return _from_mix(P, Tsat(P), q)


def state_Th(P, h):
    """State at pressure P and specific enthalpy h."""
    Ts = Tsat(P)
    f = sat(Ts)
    if f["hf"] <= h <= f["hg"]:
        return _from_mix(P, Ts, (h - f["hf"]) / (f["hg"] - f["hf"]))
    if h < f["hf"]:
        T = brentq(lambda T: liquid(T, P)[2] - h, T_TRIPLE, Ts, xtol=1e-12, rtol=1e-14)
        v, u, hh, s = liquid(T, P)
        return dict(T=T, P=P, v=v, u=u, h=h, s=s, q=0.0, phase=CPHASE)
    T = brentq(lambda T: vapor(T, P)[2] - h, Ts, T_MAX_VAPOR + 400.0, xtol=1e-12, rtol=1e-14)
    v, u, hh, s = vapor(T, P)
    return dict(T=T, P=P, v=v, u=u, h=h, s=s, q=1.0, phase=SUPERHEAT)


def state_Pv(P, v):
    """State at pressure P and specific volume v."""
    Ts = Tsat(P)
    f = sat(Ts)
    if f["vf"] <= v <= f["vg"]:
        return _from_mix(P, Ts, (v - f["vf"]) / (f["vg"] - f["vf"]))
    if v < f["vf"]:
        T = brentq(lambda T: liquid(T, P)[0] - v, 277.13, Ts, xtol=1e-12, rtol=1e-14)
        v_, u, h, s = liquid(T, P)
        return dict(T=T, P=P, v=v, u=u, h=h, s=s, q=0.0, phase=CPHASE)
    T = brentq(lambda T: vapor(T, P)[0] - v, Ts, T_MAX_VAPOR + 600.0, xtol=1e-12, rtol=1e-14)
    v_, u, h, s = vapor(T, P)
    return dict(T=T, P=P, v=v, u=u, h=h, s=s, q=1.0, phase=SUPERHEAT)


def _T_at_vf(v):
    """Temperature where saturated liquid has specific volume v (v below the critical volume)."""
    return brentq(lambda T: sat(T)["vf"] - v, 277.13, TC - 1e-6, xtol=1e-12, rtol=1e-14)


def _T_at_vg(v):
    return brentq(lambda T: sat(T)["vg"] - v, T_TRIPLE, TC - 1e-6, xtol=1e-12, rtol=1e-14)


VC = 0.003155        # critical specific volume [m^3/kg]


def state_Tv(T, v):
    """State at temperature T and specific volume v (the constant-volume path of a stop)."""
    if T < TC - 1e-9:
        f = sat(T)
        if f["vf"] < v < f["vg"]:
            return _from_mix(f["P"], T, (v - f["vf"]) / (f["vg"] - f["vf"]))
        if v >= f["vg"]:                                   # vapour: pressure from region 2
            P = brentq(lambda P: vapor(T, P)[0] - v, 1.0, f["P"], xtol=1e-9, rtol=1e-14) if v > f["vg"] else f["P"]
            vv, u, h, s = vapor(T, P)
            return dict(T=T, P=P, v=v, u=u, h=h, s=s, q=1.0, phase=SATVAP if v <= f["vg"] * (1 + 1e-12) else SUPERHEAT)
        # compressed liquid: pressure from region 1
        P = brentq(lambda P: liquid(T, P)[0] - v, f["P"], 100e6, xtol=1e-6, rtol=1e-14)
        vv, u, h, s = liquid(T, P)
        return dict(T=T, P=P, v=v, u=u, h=h, s=s, q=0.0, phase=CPHASE if v < f["vf"] * (1 - 1e-12) else SATLIQ)
    P = brentq(lambda P: vapor(T, P)[0] - v, 1.0, P_MAX * 1.5, xtol=1e-9, rtol=1e-14)
    vv, u, h, s = vapor(T, P)
    return dict(T=T, P=P, v=v, u=u, h=h, s=s, q=1.0, phase=SUPERHEAT)


def u_Tv(T, v):
    return state_Tv(T, v)["u"]


def T_from_uv(u, v, T_lo=T_TRIPLE + 0.01, T_hi=T_MAX_VAPOR):
    """Temperature for given specific energy and volume (constant-volume heating is monotonic in T)."""
    return brentq(lambda T: u_Tv(T, v) - u, T_lo, T_hi, xtol=1e-11, rtol=1e-14)


def dome(n=160):
    """Saturation dome as arrays (T, P, vf, vg, uf, ug, hf, hg, sf, sg) for plotting."""
    T = np.concatenate([np.linspace(T_TRIPLE + 0.01, 600.0, n), np.linspace(600.0, TC - 0.05, n // 2)[1:]])
    rows = [sat(float(t)) for t in T]
    return T, {k: np.array([r[k] for r in rows]) for k in rows[0]}
