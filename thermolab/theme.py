"""Interface styling: CSS, generated artwork (icons, hero banner) and HTML gauges/tiles.

Pure presentation helpers: no physics. Artwork is drawn with Matplotlib and cached.
"""
import functools
import io

import numpy as np
from matplotlib.figure import Figure
from matplotlib.patches import Circle, Polygon, Rectangle

NAVY, PANEL, EDGE = "#0b1220", "#131d2e", "#2d4466"
CYAN, ORANGE, RED, GREEN, AMBER = "#4cc9f0", "#ff8a3d", "#ef476f", "#2ec27e", "#f5b83d"

CSS = """
<style>
[data-testid="stSidebar"], [data-testid="collapsedControl"], [data-testid="stSidebarCollapsedControl"] {display:none !important;}
header[data-testid="stHeader"] {background:transparent;}
.stApp {background: radial-gradient(1100px 520px at 8% -8%, #1a3a5c 0%, #0b1220 58%) fixed;}
.block-container {padding-top:1.4rem; padding-bottom:3rem; max-width:1500px;}
h1, h2, h3 {letter-spacing:.3px;}
div.stButton > button, div.stDownloadButton > button {
  border-radius:10px; border:1px solid #2d4466; font-weight:600; color:#e6edf3;
  background:linear-gradient(180deg,#1f3f66,#162d4c); transition:all .15s ease;}
div.stButton > button:hover {border-color:#ff8a3d; box-shadow:0 0 0 2px rgba(255,138,61,.28); transform:translateY(-1px);}
div.stButton > button:active {transform:translateY(0);}
div[data-testid="stVerticalBlockBorderWrapper"] {border-radius:16px; background:rgba(19,29,46,.72);}
.banner {border-radius:16px; padding:18px 26px; margin-bottom:14px;
  background:linear-gradient(100deg,#16365a 0%,#12253f 55%,#2a1d2f 100%); border:1px solid #2d4466;}
.banner h1 {margin:0; font-size:1.9rem; color:#fff;} .banner p {margin:.25rem 0 0; color:#a9bdd6;}
.pagebar {display:flex; align-items:center; gap:14px; margin-bottom:6px;}
.pagebar .ttl {font-size:1.55rem; font-weight:800; color:#fff;}
.pagebar .tag {font-size:.78rem; padding:3px 10px; border-radius:99px; background:#1d3a5f; color:#9fd3ff; border:1px solid #2d4466;}
.tile {background:linear-gradient(180deg,#16263c,#111c2d); border:1px solid #2d4466; border-radius:12px; padding:9px 12px;}
.tile .k {font-size:.72rem; letter-spacing:1px; text-transform:uppercase; color:#8fa6c0;}
.tile .v {font-size:1.45rem; font-weight:800; color:#fff; line-height:1.2;} .tile .s {font-size:.76rem; color:#8fa6c0;}
.gauge {margin:7px 0 11px;} .glabel {display:flex; justify-content:space-between; font-size:.82rem; color:#c9d6e6; margin-bottom:3px;}
.gbar {position:relative; height:13px; border-radius:99px; background:#0c1626; border:1px solid #2d4466; overflow:hidden;}
.gfill {height:100%; border-radius:99px; transition:width .12s linear;}
.glim {position:absolute; top:-2px; bottom:-2px; width:3px; background:#ef476f; box-shadow:0 0 6px #ef476f;}
.lamps {display:flex; gap:6px; margin:4px 0 8px;}
.lamp {flex:1; text-align:center; color:#fff; font-weight:800; font-size:.78rem; border-radius:8px; padding:6px 0; letter-spacing:.8px;}
.card-title {font-size:1.12rem; font-weight:800; color:#fff; margin:.2rem 0 .1rem;}
.card-desc {font-size:.86rem; color:#a9bdd6; min-height:3.6em;}
.eqbox {border-left:4px solid #ff8a3d; padding:2px 14px; margin:8px 0; background:rgba(255,138,61,.06); border-radius:0 10px 10px 0;}
.okpill {color:#2ec27e; font-weight:800;} .badpill {color:#ef476f; font-weight:800;}
.result {border-radius:18px; padding:20px 26px; margin:4px 0 14px; color:#fff; border:2px solid rgba(255,255,255,.35);
  box-shadow:0 8px 30px rgba(0,0,0,.45);}
.result.win {background:linear-gradient(100deg,#0f7a4a 0%,#1fa968 55%,#37c47f 100%);}
.result.lose {background:linear-gradient(100deg,#7a1230 0%,#b3243f 100%);}
.result .big {font-size:2.1rem; font-weight:900; letter-spacing:1.2px; line-height:1.1;}
.result .score {font-size:3.0rem; font-weight:900; line-height:1.0;} .result .sub {font-size:1rem; opacity:.95; margin-top:4px;}
.result .row {display:flex; align-items:center; justify-content:space-between; gap:18px; flex-wrap:wrap;}
.rotab{font-family:'Consolas','Courier New',monospace;font-size:.82rem;line-height:1.35;background:#0b1420;border:1px solid #1f3147;
 border-radius:8px;padding:8px 10px}
.rotab .ro{white-space:pre;cursor:help}
.rotab .ro:hover{background:#16283d}
.warnbar {border-radius:12px; padding:9px 16px; margin:4px 0 10px; background:rgba(239,71,111,.18); border:1.5px solid #ef476f;
  color:#ffd0da; font-weight:700;}
.alertbar {border-radius:12px; padding:9px 16px; margin:4px 0 10px; background:rgba(255,166,43,.16); border:1.5px solid #ffa62b;
  color:#ffe3b0; font-weight:700;}
.phase {border-radius:14px; padding:10px 16px; margin:2px 0 10px; color:#fff; border:1px solid rgba(255,255,255,.3);}
.phase .name {font-size:1.25rem; font-weight:900; letter-spacing:1.4px;} .phase .det {font-size:.85rem; opacity:.92;}
.qbar {display:flex; height:14px; border-radius:99px; overflow:hidden; margin-top:6px; border:1px solid rgba(255,255,255,.35);}
</style>
"""


def _png(fig, transparent=True):
    buf = io.BytesIO()
    fig.savefig(buf, format="png", transparent=transparent, facecolor=fig.get_facecolor() if not transparent else "none")
    return buf.getvalue()


def _canvas(size=1.7):
    fig = Figure(figsize=(size, size), dpi=110)
    ax = fig.add_axes([0, 0, 1, 1]); ax.set_xlim(0, 1); ax.set_ylim(0, 1); ax.axis("off")
    return fig, ax


@functools.lru_cache(maxsize=None)
def icon_png(kind):
    """Small illustrative icon for a menu card."""
    fig, ax = _canvas()
    ring = dict(fc="none", ec="#2d4466", lw=2)
    ax.add_patch(Circle((.5, .5), .47, fc="#16263c", ec="#2d4466", lw=2))
    if kind == "lab":                      # cylinder, gas, piston, load, flame
        ax.add_patch(Rectangle((.3, .22), .4, .46, fc=ORANGE, ec="none", alpha=.9))
        ax.add_patch(Rectangle((.3, .52), .4, .07, fc="#d6dae0", ec="k", lw=1))
        ax.add_patch(Rectangle((.38, .59), .24, .09, fc="#59606e", ec="k", lw=1))
        ax.plot([.28, .28, .72, .72], [.72, .2, .2, .72], color="#9aa7b5", lw=4, solid_capstyle="round")
        for x in (.4, .5, .6):
            ax.add_patch(Polygon([(x - .035, .1), (x + .035, .1), (x, .18)], fc=RED, ec="none"))
    elif kind == "mission":                # target
        for r, c in ((.34, "#ef476f"), (.25, "#ffffff"), (.16, "#ef476f"), (.07, "#ffffff")):
            ax.add_patch(Circle((.5, .5), r, fc=c, ec="none"))
        ax.plot([.5, .8], [.5, .8], color=AMBER, lw=3); ax.add_patch(Polygon([(.8, .8), (.72, .79), (.79, .72)], fc=AMBER))
    elif kind == "compare":                # two curves
        V = np.linspace(.2, .8, 80)
        ax.plot(V, .14 + .1 / (V + .1) * 1.6, color=CYAN, lw=3.5); ax.plot(V, .1 + .1 / (V + .1) * 1.15, color=ORANGE, lw=3.5)
        ax.plot([.2, .2, .82], [.8, .2, .2], color="#9aa7b5", lw=2)
    elif kind == "equations":
        ax.text(.30, .55, r"$\int$", ha="center", va="center", fontsize=30, color="#ffffff")
        ax.text(.60, .53, r"$P\,dV$", ha="center", va="center", fontsize=19, color="#ffffff")
        ax.text(.5, .27, r"$\Delta U=Q-W$", ha="center", va="center", fontsize=9.5, color=AMBER)
    elif kind == "tutorial":               # open book with a light bulb
        ax.add_patch(Polygon([(.14, .30), (.48, .24), (.48, .58), (.14, .64)], fc="#e8f1fb", ec="k", lw=1))
        ax.add_patch(Polygon([(.86, .30), (.52, .24), (.52, .58), (.86, .64)], fc="#cfe0f5", ec="k", lw=1))
        for yy in (.36, .44, .52):
            ax.plot([.2, .42], [yy - .02, yy - .06], color="#59606e", lw=1.2); ax.plot([.58, .8], [yy - .06, yy - .02], color="#59606e", lw=1.2)
        ax.add_patch(Circle((.5, .76), .1, fc=AMBER, ec="k", lw=1)); ax.add_patch(Rectangle((.46, .64), .08, .05, fc="#9aa7b5", ec="k", lw=.8))
    elif kind == "verify":                 # ruler + check
        ax.add_patch(Rectangle((.22, .36), .56, .22, fc="#f5b83d", ec="k", lw=1, angle=0))
        for i in range(8):
            ax.plot([.26 + i * .065] * 2, [.58, .5 if i % 2 else .45], color="k", lw=1)
        ax.plot([.3, .45, .72], [.28, .17, .36], color=GREEN, lw=5, solid_capstyle="round", solid_joinstyle="round")
    else:                                  # validate: shield with check
        ax.add_patch(Polygon([(.5, .84), (.8, .72), (.76, .38), (.5, .14), (.24, .38), (.2, .72)], fc="#1f3f66", ec=CYAN, lw=2.5))
        ax.plot([.36, .47, .66], [.48, .38, .6], color=GREEN, lw=5, solid_capstyle="round", solid_joinstyle="round")
    return _png(fig)




def _hero_fig(bg=NAVY, cmap=None):
    fig = Figure(figsize=(14, 2.4), dpi=90, facecolor=bg)
    ax = fig.add_axes([0, 0, 1, 1]); ax.axis("off"); ax.set_xlim(0, 14); ax.set_ylim(0, 2.4)
    if cmap is not None:
        ax.imshow(np.linspace(0, 1, 256)[None, :], extent=[0, 14, 0, 2.4], cmap=cmap, aspect="auto", zorder=0)
    return fig, ax


def _glow(ax, x, y, color, lw=2.2, z=2):
    for w, al in ((10, .06), (6, .12), (lw, .95)):
        ax.plot(x, y, color=color, lw=w, alpha=al, solid_capstyle="round", zorder=z)


def _eq(ax, x=.45, y=1.28, size=44, color="#ffffff", alpha=.96):
    ax.text(x, y, r"$\Delta U\,=\,Q\,-\,W$", fontsize=size, color=color, alpha=alpha, va="center", zorder=5)


@functools.lru_cache(maxsize=None)
def hero_png(style="Minimal"):
    """Wide banner artwork: the first law, drawn as dU = Q - W."""
    fig, ax = _hero_fig(bg="#0a0f1a")
    ax.plot([.5, 13.5], [.32, .32], color="#4cc9f0", lw=1.6, alpha=.9, zorder=2)
    ax.plot([.5, 3.2], [.32, .32], color="#ff8a3d", lw=4, zorder=3)
    _eq(ax, .5, 1.45, 54, "#ffffff")
    ax.text(7.6, 1.45, "FIRST LAW OF THERMODYNAMICS\nclosed system  \u00b7  piston-cylinder", fontsize=15, color="#8fa6c0",
            va="center", linespacing=1.6, zorder=5)
    return _png(fig, transparent=False)


def _cmap():
    from matplotlib.colors import LinearSegmentedColormap
    return LinearSegmentedColormap.from_list("hero", ["#16365a", "#0f2036", "#1d1830"])


# ----------------------------------------------------------------------
def tile(label, value, sub=""):
    return f"<div class='tile'><div class='k'>{label}</div><div class='v'>{value}</div><div class='s'>{sub}</div></div>"


def gauge(label, value_txt, frac, limit_frac=None, level=0):
    col = [f"linear-gradient(90deg,{CYAN},#6fe3c1)", f"linear-gradient(90deg,{AMBER},#ffd479)", f"linear-gradient(90deg,{RED},#ff8fa3)"][level]
    lim = f"<div class='glim' style='left:{100*min(max(limit_frac,0),1):.1f}%'></div>" if limit_frac is not None else ""
    return (f"<div class='gauge'><div class='glabel'><span>{label}</span><b>{value_txt}</b></div>"
            f"<div class='gbar'><div class='gfill' style='width:{100*min(max(frac,0),1):.1f}%;background:{col}'></div>{lim}</div></div>")


PHASE_COLORS = ["#2f7fd6", "#17a9bd", "#8a52e6", "#d99a1a", "#d63a5d"]
PHASE_TEXT = ["Compressed liquid: below the boiling temperature for this pressure",
              "Saturated liquid: boiling is about to start (x = 0)",
              "Liquid-vapor mixture: boiling, temperature stays at T_sat while the quality x rises",
              "Saturated vapor: the last liquid has just evaporated (x = 1)",
              "Superheated vapor: above the boiling temperature, all vapor"]


def phase_badge(reg, q, Ttxt, Tsat_txt, extra=""):
    """Banner showing the phase of water, with a liquid/vapor mass bar."""
    fl = {0: 1.0, 1: 1.0, 2: 1.0 - q, 3: 0.0, 4: 0.0}[reg]
    names = ["COMPRESSED LIQUID", "SATURATED LIQUID", "LIQUID-VAPOR MIXTURE", "SATURATED VAPOR", "SUPERHEATED VAPOR"]
    bar = (f"<div class='qbar'><div style='width:{100*fl:.1f}%;background:#2f7fd6'></div>"
           f"<div style='width:{100*(1-fl):.1f}%;background:#e8f1fb'></div></div>")
    return (f"<div class='phase' style='background:{PHASE_COLORS[reg]}'><div class='name'>{names[reg]}"
            f"{'  &nbsp; x = %.3f' % q if reg == 2 else ''}</div>"
            f"<div class='det'>{PHASE_TEXT[reg]}.&nbsp; T = {Ttxt}, T_sat = {Tsat_txt}. {extra}</div>{bar}"
            f"<div class='det' style='display:flex;justify-content:space-between'><span>liquid {100*fl:.0f}% of the mass</span>"
            f"<span>vapor {100*(1-fl):.0f}%</span></div></div>")


def result_card(win, title, score_txt, detail):
    cls = "win" if win else "lose"
    icon = "\U0001F3C6" if win else "\u26A0\uFE0F"
    return (f"<div class='result {cls}'><div class='row'><div><div class='big'>{icon} {title}</div>"
            f"<div class='sub'>{detail}</div></div><div style='text-align:right'>{score_txt}</div></div></div>")


def lamps(levels):
    cols = [GREEN, AMBER, RED]
    names = ["PRESS", "TEMP", "VOLUME", "ENERGY", "SOLVER"]
    return "<div class='lamps'>" + "".join(
        f"<div class='lamp' style='background:{cols[l]}'>{n}</div>" for n, l in zip(names, levels)) + "</div>"
