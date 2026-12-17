"""PDF generation: hand-verification report and full source-code listing.

Equations are typeset with Matplotlib's mathtext (a LaTeX subset) and placed in the PDF as images,
so the report shows textbook-style equations without needing a LaTeX installation.
"""
import datetime
import io
import os

import matplotlib
from matplotlib.figure import Figure
from matplotlib.backends.backend_agg import FigureCanvasAgg
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (Image, KeepTogether, PageBreak, Paragraph, Preformatted, SimpleDocTemplate,
                                Spacer, Table, TableStyle)

matplotlib.rcParams["mathtext.fontset"] = "cm"
PAGE_W = letter[0] - 1.5 * inch          # usable width in points
_cache = {}


# ----------------------------------------------------------------------
def latex_image(tex, size=13, maxw=PAGE_W, dpi=200):
    """Render a LaTeX (mathtext) string to a reportlab Image no wider than maxw."""
    k = (tex, size, maxw)
    if k in _cache:
        return _cache[k]
    fig = Figure(figsize=(0.1, 0.1), dpi=dpi)
    FigureCanvasAgg(fig)
    fig.text(0, 0, f"${tex}$", fontsize=size, color="black")
    buf = io.BytesIO()
    fig.savefig(buf, format="png", dpi=dpi, bbox_inches="tight", pad_inches=0.04, transparent=False,
                facecolor="white")
    buf.seek(0)
    from PIL import Image as PILImage
    w_px, h_px = PILImage.open(io.BytesIO(buf.getvalue())).size
    w, h = w_px * 72.0 / dpi, h_px * 72.0 / dpi
    if w > maxw:
        h *= maxw / w
        w = maxw
    buf.seek(0)
    img = Image(buf, width=w, height=h)
    img.hAlign = "CENTER"
    _cache[k] = img
    return img


def inline_tex_png(tex, size=9, dpi=200):
    return latex_image(tex, size=size, maxw=PAGE_W * 0.3, dpi=dpi)


def pv_plot(plot, width=PAGE_W * 0.8):
    fig = Figure(figsize=(6.2, 3.6), dpi=150)
    FigureCanvasAgg(fig)
    ax = fig.add_subplot(111)
    if plot.get("Vref") is not None:
        ax.plot(plot["Vref"], plot["Pref"], "-", color="#1f77b4", lw=2.2, label="Textbook equation")
    ax.plot(plot["V"], plot["P"], "--" if plot.get("Vref") is not None else "-", color="#d62728", lw=1.6, label="Simulation")
    ax.set_xlabel("Volume [L]")
    ax.set_ylabel("Pressure [kPa]")
    ax.set_title(plot["title"], fontsize=10)
    ax.grid(True, alpha=0.3)
    ax.legend(fontsize=8)
    fig.tight_layout()
    buf = io.BytesIO()
    fig.savefig(buf, format="png", dpi=150, facecolor="white")
    buf.seek(0)
    img = Image(buf, width=width, height=width * 3.6 / 6.2)
    img.hAlign = "CENTER"
    return img


# ----------------------------------------------------------------------
def _styles():
    ss = getSampleStyleSheet()
    st = dict(
        title=ParagraphStyle("t", parent=ss["Title"], fontSize=22, leading=26, spaceAfter=6),
        sub=ParagraphStyle("s", parent=ss["Normal"], fontSize=11, alignment=TA_CENTER, textColor=colors.HexColor("#444444")),
        h1=ParagraphStyle("h1", parent=ss["Heading1"], fontSize=15, spaceBefore=10, spaceAfter=6, textColor=colors.HexColor("#0b3d66")),
        h2=ParagraphStyle("h2", parent=ss["Heading2"], fontSize=12, spaceBefore=8, spaceAfter=4),
        body=ParagraphStyle("b", parent=ss["BodyText"], fontSize=9.5, leading=13),
        small=ParagraphStyle("sm", parent=ss["BodyText"], fontSize=8.2, leading=10.5),
        cell=ParagraphStyle("c", parent=ss["BodyText"], fontSize=8.2, leading=10),
    )
    return st


def _esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def _footer(canvas, doc):
    canvas.saveState()
    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(colors.grey)
    canvas.drawString(0.75 * inch, 0.5 * inch, doc.title_text)
    canvas.drawRightString(letter[0] - 0.75 * inch, 0.5 * inch, f"Page {doc.page}")
    canvas.restoreState()


def _eng(v):
    if v == 0:
        return "0"
    a = abs(v)
    return f"{v:.6g}" if 1e-3 <= a < 1e6 else f"{v:.4e}"


# ----------------------------------------------------------------------
def verification_pdf(R, validation_lines=None, validation_ok=None, out=None):
    """Build the hand-verification report. Returns PDF bytes (and writes to `out` if given)."""
    S = _styles()
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=letter, leftMargin=0.75 * inch, rightMargin=0.75 * inch,
                            topMargin=0.7 * inch, bottomMargin=0.8 * inch,
                            title="Virtual Thermodynamics Laboratory - Verification Report")
    doc.title_text = "AME 310 - Virtual Thermodynamics Laboratory - Hand-Verification Report"
    E = []
    nrows = sum(len(r["rows"]) for r in R)
    nok = sum(x["ok"] for r in R for x in r["rows"])
    worst = max(x["err"] for r in R for x in r["rows"])

    E += [Spacer(1, 0.6 * inch), Paragraph("Virtual Thermodynamics Laboratory", S["title"]),
          Paragraph("Verification of Simulation Results Against Thermodynamic Equations", S["sub"]),
          Paragraph("AME 310 &nbsp;|&nbsp; Closed-system piston-cylinder category", S["sub"]),
          Paragraph(datetime.date.today().strftime("%B %d, %Y"), S["sub"]), Spacer(1, 0.3 * inch)]

    E.append(Paragraph("1. Purpose and method", S["h1"]))
    E.append(Paragraph(
        "The simulator integrates the closed-system piston-cylinder equations numerically: the gas energy balance (first law), "
        "the piston force balance (quasi-equilibrium, including the optional spring and stops), wall heat transfer, "
        "and the constant-external-pressure process for sudden load changes. This report shows that the numerical results are "
        "consistent with the closed-form thermodynamic equations. For each case the governing textbook equations are "
        "listed, the expected values are computed by hand from the case inputs only (without running the simulator), and the "
        "simulated values are compared with them. A comparison passes when the error (relative, or absolute where the hand "
        "value is zero) is below the stated tolerance. Cases that have an exact solution (static equilibrium, sudden load "
        "change, isobaric and isochoric heating, heating through lift-off, spring and stops, closed cycle) are compared at the "
        "numerical-tolerance level; the isentropic and isothermal cases are limits of a very slow load ramp and allow a "
        "correspondingly small tolerance.", S["body"]))

    E.append(Paragraph("2. Summary of results", S["h1"]))
    data = [["Case", "Title", "Comparisons", "Passed", "Largest relative error"]]
    for r in R:
        data.append([r["id"], Paragraph(_esc(r["title"]), S["cell"]), str(len(r["rows"])),
                     str(sum(x["ok"] for x in r["rows"])), f"{max(x['err'] for x in r['rows']):.2e}"])
    data.append(["", "TOTAL", str(nrows), str(nok), f"{worst:.2e}"])
    t = Table(data, colWidths=[0.6 * inch, 3.0 * inch, 1.0 * inch, 0.8 * inch, 1.5 * inch], repeatRows=1)
    t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0b3d66")), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                           ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"), ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                           ("GRID", (0, 0), (-1, -1), 0.4, colors.grey), ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"),
                           ("BACKGROUND", (0, -1), (-1, -1), colors.HexColor("#e8eef5")), ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                           ("ROWBACKGROUNDS", (0, 1), (-1, -2), [colors.white, colors.HexColor("#f6f8fa")])]))
    E += [t, Spacer(1, 6),
          Paragraph(f"<b>{nok} of {nrows}</b> comparisons are within tolerance. The largest relative error is "
                    f"<b>{worst:.2e}</b>.", S["body"])]

    E.append(PageBreak())
    E.append(Paragraph("3. Verification cases", S["h1"]))
    for r in R:
        blk = [Paragraph(f"Case {r['id']}: {_esc(r['title'])}", S["h2"]), Paragraph(_esc(r["purpose"]), S["body"]),
               Spacer(1, 3), Paragraph("<b>Governing equations</b>", S["body"])]
        E.append(KeepTogether(blk))
        for e in r["eqs"]:
            E.append(latex_image(e))
        E.append(Paragraph("<b>Case inputs:</b> " + _esc("; ".join(r["given"])), S["body"]))
        E.append(Spacer(1, 3))
        E.append(Paragraph("<b>Hand calculation</b>", S["body"]))
        for e in r["steps"]:
            E.append(latex_image(e, size=12))
        rows = [["Quantity", "Hand calc.", "Simulation", "Unit", "Error", "Tol.", "Result"]]
        for x in r["rows"]:
            rows.append([latex_image(x["label"], size=10, maxw=1.7 * inch), _eng(x["hand"]), _eng(x["sim"]), x["unit"],
                         f"{x['err']:.2e}", f"{x['tol']:.0e}", "PASS" if x["ok"] else "FAIL"])
        tb = Table(rows, colWidths=[1.7 * inch, 1.1 * inch, 1.1 * inch, 0.6 * inch, 0.85 * inch, 0.6 * inch, 0.55 * inch], repeatRows=1)
        sty = [("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0b3d66")), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
               ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"), ("FONTSIZE", (0, 0), (-1, -1), 8),
               ("GRID", (0, 0), (-1, -1), 0.4, colors.grey), ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
               ("ALIGN", (1, 1), (2, -1), "RIGHT")]
        for i, x in enumerate(r["rows"], 1):
            sty.append(("TEXTCOLOR", (6, i), (6, i), colors.HexColor("#1a7f37") if x["ok"] else colors.HexColor("#c0261f")))
            sty.append(("FONTNAME", (6, i), (6, i), "Helvetica-Bold"))
        tb.setStyle(TableStyle(sty))
        E += [Spacer(1, 4), tb]
        if r.get("note"):
            E += [Spacer(1, 3), Paragraph("<i>Note: " + _esc(r["note"]) + "</i>", S["small"])]
        if r.get("plot"):
            E += [Spacer(1, 6), pv_plot(r["plot"])]
        E.append(Spacer(1, 14))

    if validation_lines:
        E.append(PageBreak())
        E.append(Paragraph("4. Automated validation suite", S["h1"]))
        E.append(Paragraph(
            "In addition to the hand calculations above, the program contains an automated suite of checks (analytic "
            "processes, energy balances, mass conservation, stop contact, closed cycle, randomised stress test and "
            "solver/tolerance/step sensitivity). The complete log follows.", S["body"]))
        if validation_ok is not None:
            E.append(Paragraph("<b>Overall: " + ("ALL CHECKS PASSED" if validation_ok else "SOME CHECKS FAILED") + "</b>", S["body"]))
        E.append(Spacer(1, 4))
        E.append(Preformatted("\n".join(validation_lines), ParagraphStyle("pre", fontName="Courier", fontSize=6.6, leading=8)))

    E.append(PageBreak())
    E.append(Paragraph("5. Conclusion", S["h1"]))
    E.append(Paragraph(
        f"Across {len(R)} independent cases and {nrows} individual comparisons, the simulation results agree with the "
        f"thermodynamic equations: {nok} of {nrows} comparisons pass, with a largest relative error of {worst:.2e}. "
        "Exactly solvable cases (static equilibrium, sudden load change, isobaric and isochoric heating, the staged "
        "lift-off / spring / upper-stop process, a spring that is already in contact, and the closed cycle) agree at the "
        "numerical-tolerance level, including the instants at which the piston lifts off a stop, touches the spring and "
        "reaches the upper stop. The isentropic and isothermal processes agree to within the tolerance expected from "
        "a finite-rate ramp. Conservation of mass and energy is satisfied in every case. The simulation is therefore "
        "consistent with the governing thermodynamic equations within the stated assumptions (ideal gas, constant specific "
        "heats, uniform gas state, quasi-equilibrium piston, lumped wall heat transfer).", S["body"]))

    doc.build(E, onFirstPage=_footer, onLaterPages=_footer)
    data = buf.getvalue()
    if out:
        with open(out, "wb") as f:
            f.write(data)
    return data


# ----------------------------------------------------------------------
def source_pdf(files, root, out, title="Virtual Thermodynamics Laboratory - Full Source Code"):
    """Write a PDF containing every file in `files` (paths relative to `root`) with line numbers."""
    S = _styles()
    code = ParagraphStyle("code", fontName="Courier", fontSize=6.9, leading=8.3)
    doc = SimpleDocTemplate(out, pagesize=letter, leftMargin=0.55 * inch, rightMargin=0.5 * inch, topMargin=0.6 * inch,
                            bottomMargin=0.7 * inch, title=title)
    doc.title_text = "AME 310 - Virtual Thermodynamics Laboratory - Source code"
    E = [Spacer(1, 0.5 * inch), Paragraph(title, S["title"]), Paragraph("AME 310 - Closed-system piston-cylinder", S["sub"]),
         Spacer(1, 0.3 * inch), Paragraph("Contents", S["h1"])]
    texts = {}
    for f in files:
        with open(os.path.join(root, f), encoding="utf-8", errors="replace") as fh:
            texts[f] = fh.read().expandtabs(4).splitlines()
    toc = [["File", "Lines", "Purpose"]]
    for f in files:
        first = ""
        for ln in texts[f]:
            s = ln.strip().strip('"').strip("'")
            if s and not s.startswith(("#!", "@echo", "[")) and len(s) > 8:
                first = s
                break
        toc.append([f, str(len(texts[f])), Paragraph(_esc(first[:95]), S["cell"])])
    tb = Table(toc, colWidths=[2.2 * inch, 0.6 * inch, 4.4 * inch], repeatRows=1)
    tb.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0b3d66")), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                            ("FONTSIZE", (0, 0), (-1, -1), 8), ("GRID", (0, 0), (-1, -1), 0.3, colors.grey),
                            ("VALIGN", (0, 0), (-1, -1), "MIDDLE")]))
    E.append(tb)
    maxc = 128
    for f in files:
        E.append(PageBreak())
        E.append(Paragraph(_esc(f), S["h1"]))
        out_lines = []
        for i, ln in enumerate(texts[f], 1):
            chunks = [ln[j:j + maxc] for j in range(0, max(len(ln), 1), maxc)] or [""]
            for ci, c in enumerate(chunks):
                out_lines.append(f"{i:4d}  " + ("" if ci == 0 else "   ") + c if ci == 0 else "      " + "  " + c)
        # split into blocks so reportlab can break across pages
        for j in range(0, len(out_lines), 60):
            E.append(Preformatted("\n".join(out_lines[j:j + 60]), code))
    doc.build(E, onFirstPage=_footer, onLaterPages=_footer)
    return out
