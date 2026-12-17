"""Create a PDF containing the full source code of the project."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from thermolab import reports

ROOT = os.path.dirname(os.path.abspath(__file__))
FILES = (["app.py", "make_report.py", "make_source_pdf.py"]
         + sorted("thermolab/" + f for f in os.listdir(os.path.join(ROOT, "thermolab")) if f.endswith(".py"))
         + ["game/index.html"] + sorted("game/js/" + f for f in os.listdir(os.path.join(ROOT, "game", "js")) if f.endswith(".js"))
         + ["art_source/render.c", "art_source/post.py", "tools/check_js_vs_python.py", "tools/bot2.js", "tools/pw_new.py", "tools/pw_guides.py", "tools/pw_env.py", "tools/pw_tour.py", "tools/pw_finale.py", "tools/comp_test.js", "tools/check_menu_audio.py"]
         + [".streamlit/config.toml", "requirements.txt", "RUN_ME.bat", "README.md"])

if __name__ == "__main__":
    out = os.path.join(ROOT, "VirtualThermoLab_Source_Code.pdf")
    reports.source_pdf(FILES, ROOT, out)
    print("Wrote", out)
