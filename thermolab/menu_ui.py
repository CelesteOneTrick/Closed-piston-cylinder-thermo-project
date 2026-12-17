"""Look of the game's title screen and of the pages around it (Streamlit CSS + logo)."""
from __future__ import annotations

import base64
from pathlib import Path

import streamlit as st

GAME_DIR = Path(__file__).resolve().parent.parent / "game"


@st.cache_resource(show_spinner=False)
def _b64(path: str) -> str:
    return base64.b64encode(Path(path).read_bytes()).decode("ascii")


@st.cache_resource(show_spinner=False)
def css() -> str:
    bg = _b64(str(GAME_DIR / "assets" / "img" / "menu_bg.jpg"))
    font = _b64(str(GAME_DIR / "assets" / "fonts" / "Anton-Regular.ttf"))
    return f"""
<style>
@font-face {{ font-family: 'Anton'; src: url(data:font/ttf;base64,{font}) format('truetype'); }}
header[data-testid="stHeader"], footer, #MainMenu {{ display: none !important; }}
.stApp {{
  background:
    linear-gradient(90deg, rgba(8,5,3,.94) 0%, rgba(8,5,3,.72) 30%, rgba(8,5,3,.10) 62%, rgba(8,5,3,.35) 100%),
    url(data:image/jpeg;base64,{bg}) center / cover no-repeat fixed;
  color: #d6c7a4; font-family: "Courier New", Courier, monospace;
}}
.stApp::before {{ content: ""; position: fixed; inset: 0; pointer-events: none; z-index: 0;
  background: repeating-linear-gradient(0deg, rgba(0,0,0,.16) 0 2px, transparent 2px 4px); }}
.block-container {{ padding-top: 2.2rem; padding-bottom: 1rem; max-width: 1500px; }}
.logo {{ font-family: 'Anton', Impact, sans-serif; font-size: clamp(56px, 8.2vw, 124px); line-height: .92; letter-spacing: .07em;
  color: #c8742a; margin: 0 0 6px 0; filter: url(#rough);
  text-shadow: 0 2px 0 #5a2a0c, 0 0 22px rgba(200,116,42,.35), 3px 4px 0 rgba(0,0,0,.6); }}
.logo small {{ display: block; font-size: .36em; letter-spacing: .34em; color: #9b8a66; margin-top: 10px; text-shadow: none; }}
.tagline {{ font-size: 15px; letter-spacing: .22em; color: #8d7d5c; margin: 0 0 34px 4px; text-transform: uppercase; }}
div.stButton > button {{
  background: transparent !important; border: none !important; box-shadow: none !important; border-radius: 0 !important;
  color: #d6c7a4 !important; font-family: "Courier New", Courier, monospace !important; letter-spacing: .14em; text-transform: uppercase;
  justify-content: flex-start !important; padding: .18rem 0 !important; min-height: 0; width: auto !important; transform: none !important; }}
div.stButton > button p {{ font-size: 31px !important; font-weight: 700; text-shadow: 2px 2px 0 rgba(0,0,0,.7); }}
div.stButton > button:hover {{ color: #fff !important; background: transparent !important; }}
div.stButton > button:hover p {{ text-shadow: 0 0 14px rgba(255,236,190,.75), 2px 2px 0 rgba(0,0,0,.7); }}
div.stButton > button:hover p::before {{ content: "\\25B6  "; color: #c8742a; font-size: 22px; }}
div.stButton > button:focus {{ outline: none !important; box-shadow: none !important; }}
div.stButton > button:disabled p {{ opacity: .35; }}
.small-btn div.stButton > button p {{ font-size: 18px !important; }}
.xdesc {{ font-size: 14px; color: #8d7d5c; margin: -4px 0 14px 2px; max-width: 560px; line-height: 1.45; }}
.xhead {{ font-family: 'Anton', Impact, sans-serif; font-size: 54px; letter-spacing: .1em; color: #c8742a; margin: 0 0 10px; }}
div[data-testid="stMarkdownContainer"] p, li {{ color: #d6c7a4; }}
.hintbar {{ font-size: 13px; color: #7a6c4f; letter-spacing: .12em; }}
iframe {{ border: 2px solid #4a2a14 !important; background: #000; }}
</style>
<svg width="0" height="0" style="position:absolute">
 <filter id="rough"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" seed="7" result="n"/>
  <feDisplacementMap in="SourceGraphic" in2="n" scale="4.5"/></filter></svg>
"""


def logo() -> str:
    return ("<div class='logo'>DEEP SEA<br>EXPLORER<small>MARIANA TRENCH EXPEDITION</small></div>"
            "<div class='tagline'>A virtual thermodynamics laboratory &nbsp;&middot;&nbsp; AME 310</div>")
