"""Menu music and button sounds for the Streamlit pages around the game.

Streamlit has no audio API for this, so a tiny script is injected once per session. `components.html` iframes are same-origin with the
Streamlit page, so the script can install a persistent <audio> element and a few event listeners in the PARENT document:
  * the menu theme loops while a menu-style page is open and pauses on the game page (the game plays its own music),
  * every Streamlit button makes a soft tick when hovered and the click sound when pressed.
Browsers only allow sound after a click or key press, so the music starts with the first interaction. If anything is blocked the pages stay silent.
"""
from __future__ import annotations

import base64
import json
from pathlib import Path

import streamlit as st
import streamlit.components.v1 as components

AUDIO_DIR = Path(__file__).resolve().parent.parent / "game" / "assets" / "audio"


@st.cache_resource(show_spinner=False)
def _data_url(name: str) -> str:
    return "data:audio/mpeg;base64," + base64.b64encode((AUDIO_DIR / name).read_bytes()).decode("ascii")


# runs inside the Streamlit page itself (parent document); installed only once
INSTALL = r"""
(function () {
  if (window.__dse) return;
  var A = %(music)s, C = %(click)s;
  var d = { want: false, sfx: false, audio: new Audio(A), tick: new Audio(C), press: new Audio(C), last: null };
  d.audio.loop = true; d.audio.volume = 0.32; d.tick.volume = 0.16; d.tick.playbackRate = 1.9; d.press.volume = 0.55;
  d.go = function () { if (!d.want) return; var p = d.audio.play(); if (p && p.catch) p.catch(function () {}); };
  d.set = function (play, sfx) { d.want = play; d.sfx = sfx; if (play) d.go(); else d.audio.pause(); };
  window.__dse = d;
  function btn(e) { var t = e.target; return t && t.closest ? t.closest('div.stButton > button, div[data-testid="stButton"] > button') : null; }
  function once(a) { try { a.currentTime = 0; var p = a.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
  document.addEventListener('pointerdown', function (e) { d.go(); var b = btn(e); if (b && d.sfx && !b.disabled) once(d.press); }, true);
  document.addEventListener('keydown', function () { d.go(); }, true);
  document.addEventListener('pointerover', function (e) { var b = btn(e); if (b && b !== d.last && d.sfx && !b.disabled) { d.last = b; once(d.tick); } }, true);
  document.addEventListener('pointerout', function (e) { var b = btn(e); if (b && b === d.last && !(e.relatedTarget && b.contains(e.relatedTarget))) d.last = null; }, true);
})();
"""

# runs in the small iframe: installs once, then tells the page whether this is a menu-style page
CALL = r"""
<script>
(function () {
  try {
    var P = window.parent, D = P.document;
    if (!P.__dse) { var s = D.createElement('script'); s.textContent = %(install)s; D.head.appendChild(s); }
    if (P.__dse) P.__dse.set(%(play)s, %(play)s);
  } catch (e) { /* blocked: stay silent */ }
})();
</script>
"""


def sync(play: bool) -> None:
    """Call once per run, at the end of the page. play=True on menu-style pages, False on the game and lab pages."""
    s = st.session_state
    if not s.get("_dse_audio_ready"):
        install = json.dumps(INSTALL % dict(music=json.dumps(_data_url("menu_theme.mp3")), click=json.dumps(_data_url("click.mp3"))))
        s["_dse_audio_ready"] = True
    else:
        install = json.dumps("")          # already installed in this browser tab: send only the 1 KB switch
    components.html(CALL % dict(install=install, play="true" if play else "false"), height=0)
