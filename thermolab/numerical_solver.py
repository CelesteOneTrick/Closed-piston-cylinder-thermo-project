"""Numerical-methods module: ODE integration with event location (SciPy)."""
from dataclasses import dataclass, replace

from scipy.integrate import solve_ivp

# MATLAB-style names are accepted as aliases
_ALIASES = {"ode45": "RK45", "ode23": "RK23", "ode113": "LSODA", "ode15s": "BDF"}
SUPPORTED = ["RK45", "RK23", "DOP853", "LSODA", "BDF", "Radau"]


@dataclass(frozen=True)
class Settings:
    solver: str = "RK45"      # explicit adaptive Runge-Kutta (Dormand-Prince, = ode45)
    rtol: float = 1e-8
    atol: float = 1e-9
    max_step: float = 0.02    # [s]

    def with_solver(self, name):
        return replace(self, solver=name)


def integrate(rhs, events, t0, t1, y0, t_eval, s: Settings):
    """Integrate dy/dt = rhs(t, y) on [t0, t1] with terminal events."""
    method = _ALIASES.get(s.solver, s.solver)
    if method not in SUPPORTED:
        raise ValueError(f'Unsupported solver "{s.solver}".')
    return solve_ivp(rhs, (t0, t1), y0, method=method, t_eval=t_eval, events=events,
                     rtol=s.rtol, atol=s.atol, max_step=s.max_step)
