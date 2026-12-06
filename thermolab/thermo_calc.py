"""Thermodynamic-calculation module (ideal gas, constant specific heats).

Pure functions, SI units (Pa, K, m^3, kg, J). U and H are referenced to 0 K;
only differences are ever used. All functions work on scalars or NumPy arrays.
"""
import numpy as np


def pressure(m, R, T, V):
    return m * R * T / V


def volume(m, R, T, P):
    return m * R * T / P


def temperature(P, V, m, R):
    return P * V / (m * R)


def mass(P, V, T, R):
    return P * V / (R * T)


def internal_energy(m, cv, T):
    return m * cv * T


def enthalpy(m, cp, T):
    return m * cp * T


def delta_entropy(m, cp, R, T1, T2, P1, P2):
    return m * (cp * np.log(T2 / T1) - R * np.log(P2 / P1))


def isentropic_T(T1, V1, V2, k):
    return T1 * (V1 / V2) ** (k - 1)


def isentropic_P(P1, V1, V2, k):
    return P1 * (V1 / V2) ** k


def isobaric_heat(m, cp, T1, T2):
    return m * cp * (T2 - T1)


def isobaric_work(P, V1, V2):
    return P * (V2 - V1)


def isochoric_heat(m, cv, T1, T2):
    return m * cv * (T2 - T1)


def isothermal_work(m, R, T, V1, V2):
    return m * R * T * np.log(V2 / V1)


def adiabatic_work(m, cv, T1, T2):
    """Work done BY the gas in an adiabatic process, -m cv (T2 - T1)."""
    return -m * cv * (T2 - T1)


def polytropic_work(P1, V1, P2, V2, n):
    if abs(n - 1) < 1e-12:
        return P1 * V1 * np.log(V2 / V1)
    return (P2 * V2 - P1 * V1) / (1 - n)


def carnot(TL, TH):
    return max(0.0, 1.0 - TL / TH)
