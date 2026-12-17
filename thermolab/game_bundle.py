"""Builds the single-file HTML game (Deep Sea Explorer) that Streamlit shows in an iframe.

Everything is inlined (JavaScript, pictures, sounds, font) so no static-file server or extra
configuration is needed. The big base string is built once and cached; only the mode changes.
"""
from __future__ import annotations

import base64
import json
from pathlib import Path

GAME_DIR = Path(__file__).resolve().parent.parent / "game"
JS_ORDER = ["util", "audio", "thermo", "data", "world", "warp", "viz", "art", "wildlife", "room", "panels", "parts", "subart", "guide", "facility", "deaths", "finale", "main"]
FONT_FILE = GAME_DIR / "assets" / "fonts" / "Anton-Regular.ttf"
MIME = {".webp": "image/webp", ".png": "image/png", ".mp3": "audio/mpeg", ".jpg": "image/jpeg"}


def _data_uri(path: Path) -> str:
    return f"data:{MIME[path.suffix]};base64," + base64.b64encode(path.read_bytes()).decode("ascii")


def _assets_json() -> str:
    img = {p.stem: _data_uri(p) for p in sorted((GAME_DIR / "assets" / "img").glob("*.webp"))}
    audio = {p.stem: _data_uri(p) for p in sorted((GAME_DIR / "assets" / "audio").glob("*.mp3"))}
    anchors = json.loads((GAME_DIR / "assets" / "anchors.json").read_text())
    return json.dumps({"img": img, "audio": audio, "anchors": anchors}, separators=(",", ":"))


_BASE: str | None = None


def build_base() -> str:
    """The full page with the placeholder /*MODE*/ where the start mode goes."""
    global _BASE
    if _BASE is not None:
        return _BASE
    html = (GAME_DIR / "index.html").read_text(encoding="utf-8")
    font_css = ""
    if FONT_FILE.exists():
        b64 = base64.b64encode(FONT_FILE.read_bytes()).decode("ascii")
        font_css = "@font-face{font-family:Anton;src:url(data:font/ttf;base64,%s) format('truetype');}" % b64
    js = "\n".join((GAME_DIR / "js" / f"{n}.js").read_text(encoding="utf-8") for n in JS_ORDER)
    assert "</script" not in js.lower(), "JavaScript must not contain a closing script tag"
    html = html.replace("/*__FONT__*/", font_css)
    html = html.replace("<!--ASSETS-->", "<script>/*MODE*/window.ASSETS=" + _assets_json() + ";</script>")
    html = html.replace("<!--JS-->", "<script>\n" + js + "\n</script>")
    _BASE = html
    return html


def build_html(mode: str = "new") -> str:
    """mode: 'new' | 'continue' | 'free' | 'tour' (the interactive tutorial) | 'debug' (all voyages, unlimited money)."""
    if mode not in ("new", "continue", "free", "tour", "debug"):
        raise ValueError(mode)
    return build_base().replace("/*MODE*/", f"window.GAME_MODE={json.dumps(mode)};", 1)
