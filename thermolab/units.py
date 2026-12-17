"""Unit systems for the user interface. The physics always runs in SI; this module only converts for display and input.

    U = Units()                       # SI default (K, kPa, L, J, W, N, g, cm)
    U = Units.preset("English")       # psi, degF, ft3, Btu, lbf ...
    U.f("P", 101325.0)                # numeric value in the chosen pressure unit
    U.s("P", 101325.0, 1)             # "101.3 kPa"
    U.to_si("T", 80.0)                # chosen temperature unit -> K
    U.tpl("Reach [[P:350000]] within [[T:450]]")   # fills tokens with converted numbers

Conversion:  display = (SI - offset) / scale   (offset is only used by the temperature scales).
"""
import re

# quantity -> {label: (scale, offset)}
TABLE = {
    "P": {"kPa": (1e3, 0.0), "Pa": (1.0, 0.0), "bar": (1e5, 0.0), "MPa": (1e6, 0.0), "atm": (101325.0, 0.0),
          "psi": (6894.757293168, 0.0)},
    "T": {"K": (1.0, 0.0), "°C": (1.0, 273.15), "°F": (5.0 / 9.0, 255.3722222222222), "°R": (5.0 / 9.0, 0.0)},
    "V": {"L": (1e-3, 0.0), "m³": (1.0, 0.0), "cm³": (1e-6, 0.0), "ft³": (0.028316846592, 0.0), "in³": (1.6387064e-5, 0.0)},
    "L": {"cm": (1e-2, 0.0), "m": (1.0, 0.0), "mm": (1e-3, 0.0), "in": (0.0254, 0.0), "ft": (0.3048, 0.0)},
    "F": {"N": (1.0, 0.0), "kN": (1e3, 0.0), "lbf": (4.4482216152605, 0.0)},
    "E": {"J": (1.0, 0.0), "kJ": (1e3, 0.0), "Btu": (1055.05585262, 0.0), "ft·lbf": (1.3558179483314, 0.0)},
    "Pw": {"W": (1.0, 0.0), "kW": (1e3, 0.0), "Btu/h": (0.29307107, 0.0), "hp": (745.69987158, 0.0)},
    "m": {"g": (1e-3, 0.0), "kg": (1.0, 0.0), "lbm": (0.45359237, 0.0), "oz": (0.028349523125, 0.0)},
    "M": {"kg": (1.0, 0.0), "g": (1e-3, 0.0), "lbm": (0.45359237, 0.0)},
    "k": {"kN/m": (1e3, 0.0), "kN/mm": (1e6, 0.0), "N/m": (1.0, 0.0), "N/cm": (100.0, 0.0), "lbf/in": (175.12683, 0.0)},
}
NAMES = {"P": "Pressure", "T": "Temperature", "V": "Volume", "L": "Length", "F": "Force", "E": "Energy",
         "Pw": "Heater power", "m": "Fluid mass", "M": "Piston mass", "k": "Spring constant"}
PRESETS = {
    "SI (K, kPa, L, J)": dict(P="kPa", T="K", V="L", L="cm", F="N", E="J", Pw="W", m="g", M="kg", k="kN/m"),
    "Metric (°C, bar, L, kJ)": dict(P="bar", T="°C", V="L", L="cm", F="N", E="kJ", Pw="W", m="g", M="kg", k="kN/m"),
    "English (°F, psi, ft³, Btu)": dict(P="psi", T="°F", V="ft³", L="in", F="lbf", E="Btu", Pw="Btu/h", m="lbm", M="lbm", k="lbf/in"),
}
DEFAULT_PRESET = "SI (K, kPa, L, J)"
# slider steps (in the display unit) so that sliders stay usable in every unit
STEP = {
    "P": {"kPa": 5.0, "Pa": 1000.0, "bar": 0.05, "MPa": 0.005, "atm": 0.05, "psi": 0.5},
    "T": {"K": 5.0, "°C": 5.0, "°F": 10.0, "°R": 10.0},
    "V": {"L": 0.1, "m³": 0.0001, "cm³": 100.0, "ft³": 0.005, "in³": 5.0},
    "L": {"cm": 0.5, "m": 0.005, "mm": 5.0, "in": 0.25, "ft": 0.02},
    "F": {"N": 1.0, "kN": 0.001, "lbf": 0.25},
    "Pw": {"W": 1.0, "kW": 0.001, "Btu/h": 5.0, "hp": 0.001},
    "m": {"g": 0.5, "kg": 0.0005, "lbm": 0.001, "oz": 0.02},
    "M": {"kg": 0.5, "g": 500.0, "lbm": 1.0},
    "k": {"kN/m": 1.0, "kN/mm": 0.01, "N/m": 1000.0, "N/cm": 10.0, "lbf/in": 5.0},
}


class Units:
    def __init__(self, sel=None):
        self.sel = dict(PRESETS[DEFAULT_PRESET])
        if sel:
            self.sel.update({k: v for k, v in sel.items() if k in TABLE and v in TABLE[k]})

    @classmethod
    def preset(cls, name):
        return cls(PRESETS.get(name, PRESETS[DEFAULT_PRESET]))

    def key(self):
        return tuple(self.sel[k] for k in TABLE)

    # --- single unit lookup
    def lab(self, q):
        if q == "v":
            return f"{self.sel['V']}/{self.sel['m']}"
        if q == "e":
            return f"{self.sel['E']}/{self.sel['m']}"
        if q == "S":
            return f"{self.sel['E']}/{self._dT_label()}"
        if q == "se":
            return f"{self.sel['E']}/({self.sel['m']}·{self._dT_label()})"
        if q == "dT":
            return self._dT_label()
        return self.sel[q]

    def _dT_label(self):
        t = self.sel["T"]
        return {"K": "K", "°C": "K", "°F": "°R", "°R": "°R"}[t]

    def _sc(self, q):
        if q in TABLE:
            return TABLE[q][self.sel[q]]
        S = lambda k: TABLE[k][self.sel[k]][0]  # noqa: E731
        dT = TABLE["T"][self.sel["T"]][0]
        return {"v": (S("V") / S("m"), 0.0), "e": (S("E") / S("m"), 0.0),
                "S": (S("E") / dT, 0.0), "se": (S("E") / (S("m") * dT), 0.0), "dT": (dT, 0.0)}[q]

    # --- conversion
    def f(self, q, x):
        sc, off = self._sc(q)
        return (x - off) / sc

    def to_si(self, q, x):
        sc, off = self._sc(q)
        return x * sc + off

    def delta(self, q, x):
        """A difference (no offset)."""
        return x / self._sc(q)[0]

    def s(self, q, x, nd=2, sign=False):
        v = self.f(q, x)
        txt = f"{v:+.{nd}f}" if sign else f"{v:.{nd}f}"
        return f"{txt} {self.lab(q)}"

    def n(self, q, x, nd=2, sign=False):
        v = self.f(q, x)
        return f"{v:+.{nd}f}" if sign else f"{v:.{nd}f}"

    # --- sliders
    def slider_args(self, q, lo, hi, step_si=None, exact=False):
        """(min, max, step) in display units for a slider whose SI range is [lo, hi].
        exact=True keeps the limits exactly (no rounding to the step): used for physical limits."""
        a, b = self.f(q, lo), self.f(q, hi)
        st = STEP.get(q, {}).get(self.sel.get(q), None)
        if st is None:
            st = abs(self.delta(q, step_si)) if step_si else (b - a) / 100.0
        a, b = (a, b) if a <= b else (b, a)
        if exact:
            return a, b, st
        a = round(a / st) * st
        b = round(b / st) * st
        return a, b, st

    # --- text templates:  [[P:350000]] [[V:0.006:3]] [[dT:50]]
    def tpl(self, text):
        def sub(m):
            q, val, *nd = m.group(1).split(":")
            nd = int(nd[0]) if nd else (1 if q in ("P", "T", "F", "E", "Pw") else 2)
            x = float(val)
            return f"{self.f(q, x):.{nd}f} {self.lab(q)}" if q != "dT" else f"{self.delta(q, x):.{nd}f} {self.lab(q)}"
        return re.sub(r"\[\[([^\]]+)\]\]", sub, text)


SI = Units()


def lab_options(q):
    return list(TABLE[q].keys())
