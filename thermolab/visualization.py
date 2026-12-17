"""Visualization and animation module (Matplotlib only).

render_lab(sim, hist, t_max) draws the animated piston-cylinder and the four required
plots (P-t, T-t, V-t, P-V) in ONE figure; render_compare(cA, cB) overlays two cases.
Figures are created with matplotlib.figure.Figure (no pyplot state), so they can be
created every animation frame without leaking memory.
"""
import functools
import math

import numpy as np
from matplotlib.figure import Figure
from matplotlib.patches import Polygon, Rectangle

from . import piston_dynamics as pdy
from . import water as W
from .units import SI

INK = "#e6edf3"       # light text on the dark theme
BG = "#0e1624"
AXBG = "#111b2b"
GRID = "#2a3a50"
AMBER = "#d98e04"
RED = "#d6332f"
# one colour per water phase region: compressed liquid, saturated liquid, mixture, saturated vapour, superheated vapour
PHASE_COL = ["#2f7fd6", "#22c3d6", "#a66cff", "#f5b83d", "#ef476f"]
LIQ_COL, VAP_COL = "#2f7fd6", "#cfe8ff"


def gas_color(T):
    """Blue (cold) -> amber (warm) -> red (hot), interpolated per channel."""
    a = min(max((T - 250.0) / (800.0 - 250.0), 0.0), 1.0)
    stops = [0.0, 0.35, 1.0]
    r = np.interp(a, stops, [0.20, 1.00, 0.90])
    g = np.interp(a, stops, [0.55, 0.70, 0.15])
    b = np.interp(a, stops, [1.00, 0.20, 0.10])
    return (float(r), float(g), float(b))


def render_png(fig):
    """Fast PNG bytes of a figure (low compression: much quicker than the default)."""
    import io
    buf = io.BytesIO()
    fig.savefig(buf, format="png", pil_kwargs={"compress_level": 1})
    return buf.getvalue()


def _style(ax, title, xl, yl):
    ax.set_title(title, fontsize=10, color=INK)
    ax.set_xlabel(xl, fontsize=9, color=INK)
    ax.set_ylabel(yl, fontsize=9, color=INK)
    ax.tick_params(labelsize=8, colors=INK)
    ax.set_facecolor(AXBG)
    ax.grid(True, color=GRID, linewidth=0.6)
    for sp in ax.spines.values():
        sp.set_color("#3a4d68")


def _pad_lim(lo, hi):
    span = hi - lo
    pad = 0.05 * max(1.0, abs(hi)) if span < 1e-9 * max(1.0, abs(hi)) else 0.08 * span
    return lo - pad, hi + pad


def _decimate(n, nmax=500):
    if n <= nmax:
        return np.arange(n)
    return np.unique(np.r_[np.round(np.linspace(0, n - 1, nmax)).astype(int), n - 1])


def _draw_water_contents(ax, p, s, L):
    """Gas region for water: liquid at the bottom, vapour above (volumes to scale) + mass-fraction tube + phase badge."""
    xl, xr = 0.30, 0.70
    x, T, q, ph = s["x"], s["T"], s["quality"], s["phase"]
    from .simulator import _region
    reg = _region(ph, q)
    if reg in (0, 1):
        xliq = x
    elif reg in (3, 4):
        xliq = 0.0
    else:
        xliq = p.m * (1 - q) * W.sat(T)["vf"] / p.A
    xliq = min(max(xliq, 0.0), x)
    # vapour (tinted by temperature when superheated) and liquid
    vcol = VAP_COL if ph != W.SUPERHEAT else gas_color(min(T, 900.0))
    ax.add_patch(Rectangle((xl, 0), xr - xl, x, fc=vcol, ec="none", alpha=0.55 if ph != W.SUPERHEAT else 0.85))
    if xliq > 0:
        ax.add_patch(Rectangle((xl, 0), xr - xl, max(xliq, 0.004 * L), fc=LIQ_COL, ec="none", alpha=0.95))
        ax.plot([xl, xr], [max(xliq, 0.004 * L)] * 2, color="#bfe3ff", lw=1.3)
    if reg == 2:
        rng = np.random.default_rng(3)
        nb = int(6 + 26 * min(q * 3, 1.0))
        bx = rng.uniform(xl + 0.02, xr - 0.02, nb)
        by = rng.uniform(0.0, max(xliq, 0.01 * L), nb)
        ax.plot(bx, by, "o", ms=3.0, mfc="none", mec="#e8f6ff", mew=0.8, zorder=3)
    # mass-fraction tube (not to scale): contents by mass
    tx0, tx1, ty0, ty1 = 0.045, 0.145, 0.05 * L, 0.95 * L
    fl = {0: 1.0, 1: 1.0, 2: 1.0 - q, 3: 0.0, 4: 0.0}[reg]
    hh = ty1 - ty0
    ax.add_patch(Rectangle((tx0, ty0), tx1 - tx0, hh, fc="#101a2a", ec="#9aa7b5", lw=1.0, zorder=2))
    if fl > 0:
        ax.add_patch(Rectangle((tx0, ty0), tx1 - tx0, hh * fl, fc=LIQ_COL, ec="none", zorder=3))
    if fl < 1:
        ax.add_patch(Rectangle((tx0, ty0 + hh * fl), tx1 - tx0, hh * (1 - fl), fc="#e8f1fb", ec="none", alpha=0.85, zorder=3))
    ax.text((tx0 + tx1) / 2, ty1 + 0.035 * L, "mass", ha="center", fontsize=7, color=INK)
    ax.text((tx0 + tx1) / 2, ty0 - 0.055 * L, f"liquid {100*fl:.0f}%\nvapor {100*(1-fl):.0f}%", ha="center", va="top",
            fontsize=6.5, color=INK)
    # badge with the phase name
    ax.add_patch(Rectangle((0.02, 1.27 * L), 0.96, 0.12 * L, fc=PHASE_COL[reg], ec="none", zorder=5))
    ax.text(0.5, 1.33 * L, W.SHORT_PHASE[reg] + (f"   x = {q:.3f}" if reg == 2 else ""), ha="center", va="center",
            fontsize=8.2, color="white", weight="bold", zorder=6)


def anim_scale(p, x):
    """Height of the drawn cylinder [m]."""
    if pdy.is_water(p):             # the view zooms with the volume: liquid is ~1000x denser than vapour
        return min(p.Lmax, max(1.7 * x, 0.012))
    return min(p.Lmax, max(2.6 * p.x0, (p.x_hi + 0.15) if p.stop_hi else 0.0, (p.xs + 0.30) if p.spring_on else 0.0))


def _draw_animation(ax, sim, s, U=SI, Lfix=None):
    p = sim.p
    water = pdy.is_water(p)
    L = Lfix if Lfix else anim_scale(p, s["x"])
    th = 0.035 * L
    s = dict(s, x=min(s["x"], L - 3 * th))
    xl, xr = 0.20, 0.80
    ax.set_facecolor(AXBG)
    ax.set_xlim(0, 1)
    ax.set_ylim(-0.25 * L, 1.45 * L)
    ax.set_xticks([])
    ax.set_yticks([])
    ax.set_title("Piston-cylinder" + (" (zoom follows volume)" if water else ""), fontsize=10, color=INK)
    wall = "#6b7785"
    for x0, x1 in ((0.13, xl), (xr, 0.87)):
        ax.add_patch(Rectangle((x0, -0.04 * L), x1 - x0, 1.07 * L, fc=wall, ec="k", lw=0.8))
    ax.add_patch(Rectangle((0.13, -0.04 * L), 0.74, 0.04 * L, fc=wall, ec="k", lw=0.8))
    show_lo = p.stop_lo and p.x_lo < 1.2 * L
    show_hi = p.stop_hi and p.x_hi + th < 1.2 * L
    if show_lo:                                      # lower stop: brackets on the wall, below the piston
        for xa, xb in ((xl, xl + 0.07), (xr - 0.07, xr)):
            ax.add_patch(Rectangle((xa, p.x_lo - 0.025 * L), xb - xa, 0.025 * L, fc=AMBER, ec="k", lw=0.8, zorder=3))
        ax.text(0.885, p.x_lo - 0.012 * L, "lower stop", fontsize=8, color=AMBER, va="center")
    if show_hi:                                      # upper stop: brackets above the piston
        for xa, xb in ((xl, xl + 0.07), (xr - 0.07, xr)):
            ax.add_patch(Rectangle((xa, p.x_hi + th), xb - xa, 0.025 * L, fc=AMBER, ec="k", lw=0.8, zorder=3))
        ax.text(0.885, p.x_hi + th + 0.012 * L, "upper stop", fontsize=8, color=AMBER, va="center")
    x = s["x"]
    if water:
        _draw_water_contents(ax, p, s, L)
    else:
        ax.add_patch(Rectangle((xl, 0), xr - xl, x, fc=gas_color(s["T"]), ec="none", alpha=0.92))
    ax.add_patch(Rectangle((xl, x), xr - xl, th, fc="#cfd6de", ec="k", lw=1.2))
    if p.spring_on and not (water and p.xs > 1.15 * L):   # spring between the piston (or its contact height) and the top
        y_top = 0.985 * L
        y_bot = max(x, p.xs) + th
        if y_top - y_bot > 0.03 * L:
            ys = np.linspace(y_bot, y_top, 25)
            xs_ = 0.5 + 0.13 * np.array([0] + [(-1) ** i for i in range(23)] + [0])
            ax.plot(xs_, ys, color="#41d6c3" if s["engaged"] else "#8a9bb0", lw=2.0, zorder=4)
        ax.plot([xl, xr], [y_top, y_top], color="#8a9bb0", lw=2.5)
        ax.text(0.885, max(p.xs, x) + th + 0.02 * L, "spring" + (f" ({U.s('F', s['Fspring'], 0)})" if s["engaged"] else " (not touching)"),
                fontsize=8, color="#41d6c3", va="center")
    if s["F"] > 1:                                   # load blocks
        hl = 0.14 * L * min(s["F"] / 6000.0, 1.0)
        y0 = x + th
        ax.add_patch(Rectangle((0.30, y0), 0.40, hl, fc="#59606e", ec="k", lw=0.8))
        ax.text(0.5, y0 + hl / 2, U.s("F", s["F"], 0), ha="center", va="center", fontsize=8, color="white", weight="bold")
    if abs(s["Q"]) >= 0.5:                           # heat arrows
        yT, yB = -0.06 * L, -0.20 * L
        col = RED if s["Q"] > 0 else "#2d6fd1"
        for xc in (0.33, 0.5, 0.67):
            pts = [(xc - 0.05, yB), (xc + 0.05, yB), (xc, yT)] if s["Q"] > 0 else \
                  [(xc - 0.05, yT), (xc + 0.05, yT), (xc, yB)]
            ax.add_patch(Polygon(pts, closed=True, fc=col, ec="none"))
    ax.text(0.5, max(x / 2, 0.06 * L), f"{U.s('P', s['P'], 1)}\n{U.s('T', s['T'], 1)}\n{U.s('V', s['V'], 3)}",
            ha="center", va="center", fontsize=11, color="#0b1220" if (water and s["phase"] != W.SUPERHEAT) else "white",
            weight="bold", bbox=dict(boxstyle="round,pad=0.25", fc="#ffffffaa", ec="none") if water else None, zorder=7)
    ax.text(0.5, 1.45 * L if water else 1.40 * L, "" if water else "P_atm acts on top", ha="center", fontsize=8, color=INK)
    for sp in ax.spines.values():
        sp.set_color("#3a4d68")


def _ax_label(U, q, name):
    return f"{name} [{U.lab(q)}]"


@functools.lru_cache(maxsize=1)
def _dome():
    T, d = W.dome(120)
    return T, d


def render_lab(sim, h, t_max, U=SI, figsize=(13.5, 7.4)):
    p, s, lim = sim.p, sim.snapshot(), sim.p.limits
    water = pdy.is_water(p)
    fig = Figure(figsize=figsize, dpi=72, facecolor=BG)
    gs = fig.add_gridspec(2, 3, width_ratios=[2.0, 1.25, 1.25], hspace=0.42, wspace=0.30,
                          left=0.03, right=0.985, top=0.94, bottom=0.09)
    axA = fig.add_subplot(gs[:, 0])
    axP, axT = fig.add_subplot(gs[0, 1]), fig.add_subplot(gs[0, 2])
    axV, axPV = fig.add_subplot(gs[1, 1]), fig.add_subplot(gs[1, 2])
    _draw_animation(axA, sim, s, U)

    idx = _decimate(len(h["t"]))
    t = h["t"][idx]
    P, T, V = U.f("P", h["P"][idx]), U.f("T", h["T"][idx]), U.f("V", h["V"][idx])
    Pe = U.f("P", p.Patm + (p.mp * p.g + h["F"][idx]) / p.A)
    xl_ = (U.f("P", lim.Pmax) if math.isfinite(lim.Pmax) else None)

    axP.plot(t, Pe, "--", color=AMBER, lw=1.1)
    axP.plot(t, P, color="#4cc9f0", lw=1.8)
    if xl_ is not None:
        axP.axhline(xl_, color=RED, ls=":", lw=1.3)
    _style(axP, "Pressure vs time  (dashed: P_ext)", "t [s]", _ax_label(U, "P", "P"))
    axP.set_xlim(0, t_max); axP.set_ylim(*_pad_lim(min(P.min(), Pe.min()), max(P.max(), Pe.max())))

    axT.plot(t, T, color="#ff8a3d", lw=1.8)
    ylo, yhi = T.min(), T.max()
    if water:
        Ts = U.f("T", np.array([W.Tsat(float(min(max(x, 1000.0), 2.0e7))) for x in h["P"][idx]]))
        axT.plot(t, Ts, "--", color="#22c3d6", lw=1.1, label="T_sat at P")
        axT.legend(fontsize=7, frameon=False, labelcolor=INK, loc="lower right")
        ylo, yhi = min(ylo, Ts.min()), max(yhi, Ts.max())
    for v in (lim.Tmax, lim.Tmin):
        if math.isfinite(v):
            axT.axhline(U.f("T", v), color=RED, ls=":", lw=1.3)
    _style(axT, "Temperature vs time", "t [s]", _ax_label(U, "T", "T"))
    axT.set_xlim(0, t_max); axT.set_ylim(*_pad_lim(ylo, yhi))

    axV.plot(t, V, color="#3ddc97", lw=1.8)
    if p.stop_lo:
        axV.axhline(U.f("V", p.A * p.x_lo), color=AMBER, ls="--", lw=1)
    if p.stop_hi:
        axV.axhline(U.f("V", p.A * p.x_hi), color=AMBER, ls="--", lw=1)
    if p.spring_on:
        axV.axhline(U.f("V", p.A * p.xs), color="#41d6c3", ls="-.", lw=1)
    if math.isfinite(lim.Vmax):
        axV.axhline(U.f("V", lim.Vmax), color=RED, ls=":", lw=1.3)
    _style(axV, "Volume vs time  (dashed: stops, dash-dot: spring contact)", "t [s]", _ax_label(U, "V", "V"))
    axV.set_xlim(0, t_max); axV.set_ylim(*_pad_lim(V.min(), V.max()))

    Vc, Pc = U.f("V", s["V"]), U.f("P", s["P"])
    if water:
        Vref = np.linspace(max(p.A * p.x_lo, 1e-9), p.A * p.x_hi, 400)
        d = _dome()[1]
        axPV.plot(U.f("V", p.m * d["vf"]), U.f("P", d["P"]), "-", color=PHASE_COL[1], lw=1, label="sat. liquid")
        axPV.plot(U.f("V", p.m * d["vg"]), U.f("P", d["P"]), "-", color=PHASE_COL[3], lw=1, label="sat. vapor")
    else:
        Vref = np.linspace(max(p.A * p.x_lo, 0.2 * p.V0), min(p.A * p.x_hi, 5 * p.V0), 400)
        axPV.plot(U.f("V", Vref), U.f("P", p.P0 * p.V0 / Vref), "--", color="#7d8791", lw=1, label="isotherm")
        axPV.plot(U.f("V", Vref), U.f("P", p.P0 * (p.V0 / Vref) ** p.k), "-.", color="#9b59b6", lw=1, label="isentrope")
    Pbal = np.full_like(Vref, pdy.load_base(s["F"], p)) + (p.ks * np.maximum(Vref / p.A - p.xs, 0.0) if p.spring_on else 0.0)
    Pbal = Pbal / p.A
    axPV.plot(U.f("V", Vref), U.f("P", Pbal), ":", color="#3ddc97", lw=1.4, label="force balance")
    axPV.plot(V, P, color="#f5d547", lw=1.8)
    axPV.plot([Vc], [Pc], "o", color=RED, mec="k", ms=7)
    if math.isfinite(lim.Pmax):
        axPV.axhline(U.f("P", lim.Pmax), color=RED, ls=":", lw=1.3)
    if math.isfinite(lim.Vmax):
        axPV.axvline(U.f("V", lim.Vmax), color=RED, ls=":", lw=1.3)
    _style(axPV, "P-V diagram  (dotted green: force balance)", _ax_label(U, "V", "V"), _ax_label(U, "P", "P"))
    axPV.set_xlim(*_pad_lim(V.min(), V.max())); axPV.set_ylim(*_pad_lim(P.min(), P.max()))
    if water:
        axPV.legend(fontsize=7, frameon=False, labelcolor=INK, loc="upper right")
    return fig


def render_phase(sim, h, U=SI, figsize=(12.5, 3.9)):
    """Water only: T-v and P-v diagrams with the saturation dome, and the heating curve (T vs heat added)."""
    p, s = sim.p, sim.snapshot()
    Td, d = _dome()
    fig = Figure(figsize=figsize, dpi=72, facecolor=BG)
    gs = fig.add_gridspec(1, 3, wspace=0.27, left=0.055, right=0.985, top=0.88, bottom=0.17)
    axTv, axPv, axQ = (fig.add_subplot(gs[0, i]) for i in range(3))
    idx = _decimate(len(h["t"]))
    v = h["V"][idx] / p.m
    Tp, Pp, ph = h["T"][idx], h["P"][idx], h["ph"][idx].astype(int)
    q = h["q"][idx]
    from .simulator import _region
    reg = np.array([_region(a, b) for a, b in zip(ph, q)])
    vf, vg = U.f("v", d["vf"]), U.f("v", d["vg"])
    for ax, yd_f, yd_g, yp, yc, ylab, qy, logy in (
            (axTv, U.f("T", Td), U.f("T", Td), U.f("T", Tp), U.f("T", s["T"]), _ax_label(U, "T", "T"), "T", False),
            (axPv, U.f("P", d["P"]), U.f("P", d["P"]), U.f("P", Pp), U.f("P", s["P"]), _ax_label(U, "P", "P"), "P", True)):
        ax.fill_betweenx(yd_f, vf, vg, color="#a66cff", alpha=0.13, lw=0)
        ax.plot(vf, yd_f, color=PHASE_COL[1], lw=1.4, label="saturated liquid")
        ax.plot(vg, yd_g, color=PHASE_COL[3], lw=1.4, label="saturated vapor")
        ax.plot(U.f("v", v), yp, color="#f5d547", lw=1.6)
        ax.plot([U.f("v", s["v"])], [yc], "o", color=RED, mec="k", ms=7, zorder=5)
        ax.set_xscale("log")
        if logy:
            ax.set_yscale("log")
        _style(ax, ("T-v" if qy == "T" else "P-v") + " diagram with the saturation dome", _ax_label(U, "v", "v"), ylab)
        vp = U.f("v", v)
        vg_at_pmin = U.f("v", float(np.interp(Pp.min(), d["P"], d["vg"])))
        ax.set_xlim(min(vf.min(), vp.min()) * 0.8, max(vp.max(), vg_at_pmin) * 4)
        if qy == "T":
            ax.set_ylim(U.f("T", min(Tp.min(), 273.0) - 5), U.f("T", max(Tp.max(), 647.0) * 1.04))
        else:
            ax.set_ylim(U.f("P", max(Pp.min() / 10, 500.0)), U.f("P", max(Pp.max() * 10, 2.4e7)))
    axTv.text(0.04, 0.9, "compressed\nliquid", transform=axTv.transAxes, color=PHASE_COL[0], fontsize=8, va="top", weight="bold")
    axTv.text(0.42, 0.58, "L + V", transform=axTv.transAxes, color=PHASE_COL[2], fontsize=9, ha="center", weight="bold")
    axTv.text(0.9, 0.92, "superheated\nvapor", transform=axTv.transAxes, color=PHASE_COL[4], fontsize=8, ha="right", va="top", weight="bold")
    axPv.legend(fontsize=7, frameon=False, labelcolor=INK, loc="upper right")
    # heating curve
    Qn = U.f("E", h["Qnet"][idx])
    for code in range(5):
        m_ = reg == code
        if np.any(m_):
            axQ.plot(Qn[m_], U.f("T", Tp[m_]), ".", ms=3.2, color=PHASE_COL[code], label=W.PHASE_NAMES[code])
    axQ.plot(Qn, U.f("T", Tp), "-", lw=0.8, color="#8fa6c0", alpha=0.6, zorder=1)
    axQ.plot([U.f("E", s["Qnet"])], [U.f("T", s["T"])], "o", color=RED, mec="k", ms=7, zorder=5)
    _style(axQ, "Heating curve: temperature vs net heat added", _ax_label(U, "E", "Q net"), _ax_label(U, "T", "T"))
    axQ.legend(fontsize=7, frameon=False, labelcolor=INK, loc="lower right")
    axQ.set_xlim(*_pad_lim(Qn.min(), Qn.max())); axQ.set_ylim(*_pad_lim(U.f("T", Tp).min(), U.f("T", Tp).max()))
    return fig


def render_compare(cA, cB, U=SI, figsize=(11, 7), t=None):
    """Curves of both cases. With t given, only the part up to time t is drawn, with a dot at the present state (playback)."""
    fig = Figure(figsize=figsize, dpi=90, facecolor=BG)
    axs = fig.subplots(2, 2)
    fig.subplots_adjust(hspace=0.38, wspace=0.28, left=0.07, right=0.98, top=0.93, bottom=0.08)
    specs = [(_ax_label(U, "P", "Pressure"), "t [s]", lambda h: (h["t"], U.f("P", h["P"]))),
             (_ax_label(U, "T", "Temperature"), "t [s]", lambda h: (h["t"], U.f("T", h["T"]))),
             (_ax_label(U, "V", "Volume"), "t [s]", lambda h: (h["t"], U.f("V", h["V"]))),
             ("P-V diagram", _ax_label(U, "V", "V"), lambda h: (U.f("V", h["V"]), U.f("P", h["P"])))]
    for ax, (title, xl, fn) in zip(axs.ravel(), specs):
        for c, col, lab in ((cA, "#4cc9f0", "Case A"), (cB, "#ff8a3d", "Case B")):
            if c is None:
                continue
            h = c["h"]
            if t is not None:
                tt = float(min(max(t, h["t"][0]), h["t"][-1]))
                keep = h["t"] <= tt
                h = {k: np.append(val[keep], np.interp(tt, h["t"], val)) if isinstance(val, np.ndarray) and len(val) == len(keep) else val
                     for k, val in h.items()}
            X, Y = fn(h)
            i = _decimate(len(X))
            ax.plot(X[i], Y[i], color=col, lw=1.8, label=lab)
            if t is not None:
                ax.plot([X[-1]], [Y[-1]], "o", color=col, ms=6)
        _style(ax, title, xl, "")
        if cA is not None or cB is not None:
            ax.legend(fontsize=8, frameon=False, labelcolor=INK)
    return fig


def snapshot_at(c, t):
    """State of a captured case at time t (interpolated from its history)."""
    h, p = c["h"], c["p"]
    t = float(min(max(t, h["t"][0]), h["t"][-1]))
    f = lambda k: float(np.interp(t, h["t"], h[k]))  # noqa: E731
    i = int(min(np.searchsorted(h["t"], t), len(h["t"]) - 1))
    x = f("x")
    return dict(t=t, x=x, T=f("T"), V=p.A * x, P=f("P"), Q=f("Q"), F=f("F"), Fspring=f("Fs"),
                engaged=bool(p.spring_on and x > p.xs + 1e-12), quality=f("q"), phase=int(round(h["ph"][i])))


def case_end_time(c):
    return float(c["h"]["t"][-1]) if c else 0.0


def render_cylinders(cA, cB, t, U=SI, figsize=(13.5, 8.6)):
    """The two cases side by side at time t: one cylinder for A and one for B (same scale when both are gases)."""
    from types import SimpleNamespace
    fig = Figure(figsize=figsize, dpi=72, facecolor=BG)
    axs = fig.subplots(1, 2)
    fig.subplots_adjust(left=0.02, right=0.98, top=0.90, bottom=0.03, wspace=0.06)
    cases = [(cA, "Case A", "#4cc9f0"), (cB, "Case B", "#ff8a3d")]
    snaps = [snapshot_at(c, t) if c else None for c, _, _ in cases]
    Lfix = None
    live = [(c, s) for (c, _, _), s in zip(cases, snaps) if c]
    if len(live) == 2 and not any(pdy.is_water(c["p"]) for c, _ in live):
        Lfix = max(anim_scale(c["p"], s["x"]) for c, s in live)
    for ax, (c, name, col), s in zip(axs, cases, snaps):
        if c is None:
            ax.set_facecolor(AXBG)
            ax.set_xticks([])
            ax.set_yticks([])
            ax.text(0.5, 0.5, f"{name}: empty", ha="center", va="center", color=INK, fontsize=11, transform=ax.transAxes)
            continue
        _draw_animation(ax, SimpleNamespace(p=c["p"]), s, U, Lfix)
        ax.set_title(f"{name}   (t = {s['t']:.1f} s)", fontsize=11, color=col, weight="bold")
    return fig
