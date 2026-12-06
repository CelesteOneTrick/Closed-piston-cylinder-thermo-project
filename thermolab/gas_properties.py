"""Fluid-property module: ideal gases with constant specific heats.

Room-temperature values after Cengel & Boles, Table A-2. R and cv are tabulated;
cp = cv + R so that the Mayer relation holds exactly. SI units [J/(kg K)].
"""
from dataclasses import dataclass

RU = 8314.462618  # universal gas constant [J/(kmol K)]

_TABLE = {
    "air": ("Air", 287.0, 718.0),
    "nitrogen": ("Nitrogen", 296.8, 743.0),
    "oxygen": ("Oxygen", 259.8, 658.0),
    "helium": ("Helium", 2076.9, 3115.6),
    "argon": ("Argon", 208.1, 312.2),
    "carbon dioxide": ("Carbon dioxide", 188.9, 657.0),
    "hydrogen": ("Hydrogen", 4124.0, 10183.0),
    "ammonia": ("Ammonia", 488.2, 1605.0),
}


@dataclass(frozen=True)
class Gas:
    name: str
    R: float
    cv: float
    cp: float
    k: float
    M: float


def list_gases():
    return [v[0] for v in _TABLE.values()]


def get_gas(name: str) -> Gas:
    key = str(name).strip().lower()
    if key not in _TABLE:
        raise ValueError(f'Unknown gas "{name}".')
    nm, R, cv = _TABLE[key]
    cp = cv + R
    return Gas(nm, R, cv, cp, cp / cv, RU / R)
