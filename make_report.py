"""Create the hand-verification report PDF (equations, hand calculations, tables, plots)."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from thermolab import verify, reports

if __name__ == "__main__":
    print("Running hand-verification cases ...")
    R = verify.run_all(progress=lambda f, t: print(f"  {t}"))
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "VirtualThermoLab_Verification_Report.pdf")
    reports.verification_pdf(R, out=out)
    print("Wrote", out)
