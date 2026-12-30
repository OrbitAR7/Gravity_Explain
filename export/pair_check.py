"""Checks the browser's two-satellite calculation in another way, and writes tests/pair.json.

Both satellites fly in Newton's equations around the Earth, once with and once without a patch of mass on the
ground (288 points). Two terms are taken out, as in the browser: the added mass itself and the shift of the Earth's
middle. The solid Earth does not give way here. Needs numpy and scipy.
"""
import json
import os

import numpy as np
from scipy.integrate import solve_ivp

GM, G, R = 3.986004415e14, 6.6743e-11, 6371e3
HEIGHT, APART, PATCH = 490e3, 220e3, 150e3
MASS = 1e12 * 1e5  # large enough to stand clear of rounding, still tiny beside the Earth (scaled back below)


def patch(rings=12, spokes=24):
    out = []
    for i in range(rings):
        a = np.arccos(1 - (1 - np.cos(PATCH / R)) * (i + .5) / rings)
        for j in range(spokes):
            b = 2 * np.pi * (j + .5) / spokes
            out.append([np.cos(a), np.sin(a) * np.cos(b), np.sin(a) * np.sin(b)])
    return np.array(out) * R


POINTS = patch()
MIDDLE = POINTS.mean(0)


def rate(_, y, mass):
    r, v = y[:3], y[3:]
    d = np.linalg.norm(r)
    a = -GM * r / d**3
    if mass:
        s = POINTS - r
        a = a + G * mass * (s / (np.linalg.norm(s, axis=1) ** 3)[:, None]).mean(0)
        a = a + G * mass * r / d**3  # without its own mass
        a = a - G * mass * (MIDDLE / d**3 - 3 * (r @ MIDDLE) * r / d**5)  # without the shift of the middle
    return np.concatenate([v, a])


def fly(lead, times, mass):
    r, n = R + HEIGHT, np.sqrt(GM / (R + HEIGHT) ** 3)
    start = -600 - lead  # both are left to themselves at the same place, 600 s before they pass the patch
    a = n * (start + lead)
    y = np.array([np.cos(a), np.sin(a), 0, -n * np.sin(a), n * np.cos(a), 0]) * r
    return solve_ivp(rate, (start, times[-1]), y, "DOP853", times, args=(mass,), rtol=3e-14, atol=1e-9).y[:3].T


n = np.sqrt(GM / (R + HEIGHT) ** 3)
lag = 2 * np.arcsin(APART / 2 / (R + HEIGHT)) / n
times = np.arange(-285., 286., 15.)
gap = {m: np.linalg.norm(fly(lag / 2, times, m) - fly(-lag / 2, times, m), axis=1) for m in (0, MASS)}
change = (gap[MASS] - gap[0]) * 1e6 / (MASS / 1e12)
json.dump([[float(t), float(x)] for t, x in zip(times, change)],
          open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tests", "pair.json"), "w"))
print("largest change for a billion tonnes:", change.max(), "micrometres")
