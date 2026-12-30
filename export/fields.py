"""Turns the monthly GRACE and GRACE-FO gravity fields of NASA's Jet Propulsion Laboratory into the site's data.

    python export/fields.py FOLDER

FOLDER holds grace/, grace-fo/ (the GSM-2 files, unconstrained, to degree 60) and corrections/ (TN-13, TN-14 and
the ICE-6G_D rebound rate). Writes public/data/geoid.bin, water.bin, months.json and tests/reference.json.
"""
import glob
import gzip
import json
import os
import sys
from datetime import date, timedelta

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "public", "data")
L = 60
N = np.arange(L + 1)
GM, G, A = 3.986004415e14, 6.6743e-11, 6378136.3
RADIUS_KM = 6371.0
FILTER_KM = 300
STEP_CM = 0.001  # one unit in water.bin

# load numbers k of Wahr, Molenaar and Bryan (1998), Table 1, degree 1 for the centre of figure
WAHR = {0: 0, 1: .027, 2: -.303, 3: -.194, 4: -.132, 5: -.104, 6: -.089, 7: -.081, 8: -.076, 9: -.072, 10: -.069,
        12: -.064, 15: -.058, 20: -.051, 30: -.040, 40: -.033, 50: -.027, 70: -.020}
LOVE = np.interp(N, list(WAHR), list(WAHR.values()))

# the smooth Earth that heights are counted from: WGS 84
WGS_GM, WGS_A, WGS_F, WGS_J2 = 3.986004418e14, 6378137.0, 1 / 298.257223563, 1.082629821e-3


def gaussian(radius_km):
    """Weights of a Gaussian filter per degree (Jekeli's recursion)."""
    b = np.log(2) / (1 - np.cos(radius_km / RADIUS_KM))
    w = np.zeros(L + 1)
    w[0], w[1] = 1, (1 + np.exp(-2 * b)) / (1 - np.exp(-2 * b)) - 1 / b
    for n in range(1, L):
        w[n + 1] = -(2 * n + 1) / b * w[n] + w[n - 1]
    return w


def legendre(lat):
    """Fully normalised (4 pi) functions, shape (degree, order, latitude)."""
    s, c = np.sin(lat), np.cos(lat)
    P = np.zeros((L + 1, L + 1, len(lat)))
    P[0, 0] = 1
    for m in range(1, L + 1):
        P[m, m] = (np.sqrt(3) if m == 1 else np.sqrt((2 * m + 1) / (2 * m))) * c * P[m - 1, m - 1]
    for m in range(L):
        P[m + 1, m] = np.sqrt(2 * m + 3) * s * P[m, m]
        for n in range(m + 2, L + 1):
            a = np.sqrt((4 * n * n - 1) / (n * n - m * m))
            b = np.sqrt((2 * n + 1) * ((n - 1) ** 2 - m * m) / ((2 * n - 3) * (n * n - m * m)))
            P[n, m] = a * s * P[n - 1, m] - b * P[n - 2, m]
    return P


def read_field(path):
    F = np.zeros((2, L + 1, L + 1))
    with gzip.open(path, "rt") as f:
        for line in f:
            if line.startswith(("GRCOF2", "GRDOTA")):
                p = line.split()
                n, m = int(p[1]), int(p[2])
                if n <= L:
                    F[:, n, m] = float(p[3]), float(p[4])
    return F


def days(path):
    """First day of a monthly field and the day after its last, from the file name."""
    a, b = os.path.basename(path).split("_")[1].split("-")
    a, b = (date(int(x[:4]), 1, 1) + timedelta(int(x[4:]) - 1) for x in (a, b))
    return a, b + timedelta(1)


def decimal_year(start, end):
    middle = (start.toordinal() + end.toordinal()) / 2
    y = date.fromordinal(int(middle)).year
    a, b = date(y, 1, 1).toordinal(), date(y + 1, 1, 1).toordinal()
    return y + (middle - a) / (b - a)


def corrections(folder):
    laser_ranging, degree_one, body = {}, {}, False
    for line in open(glob.glob(f"{folder}/corrections/TN-14*")[0]):
        if body:
            p = line.split()
            laser_ranging[date(1858, 11, 17) + timedelta(float(p[0]))] = float(p[2]), float(p[5])
        body = body or line.startswith("Product:")
    for line in open(glob.glob(f"{folder}/corrections/TN-13*")[0]):
        if line.startswith("GRCOF2"):
            p = line.split()
            d = date(int(p[7][:4]), int(p[7][4:6]), int(p[7][6:8]))
            degree_one.setdefault(d, {})[int(p[2])] = float(p[3]), float(p[4])
    return laser_ranging, degree_one


def monthly_change(folder, files, F):
    """The fields with C20, C30 and degree 1 replaced, the ice age rebound and the 2004 to 2009 average removed."""
    F = F.copy()
    spans = [days(f) for f in files]
    laser_ranging, degree_one = corrections(folder)
    keep = np.ones(len(files), bool)
    for i, (start, _) in enumerate(spans):
        a = min(laser_ranging, key=lambda d: abs((d - start).days))
        b = min(degree_one, key=lambda d: abs((d - start).days))
        keep[i] = abs((b - start).days) < 15
        F[i, 0, 2, 0] = laser_ranging[a][0]
        if "GRFO" in files[i]:
            F[i, 0, 3, 0] = laser_ranging[a][1]
        F[i, :, 1, 0], F[i, :, 1, 1] = degree_one[b][0], degree_one[b][1]
    F[:, :, 0, 0] = 0
    t = np.array([decimal_year(*s) for s in spans])
    rate = read_field(glob.glob(f"{folder}/corrections/*GIA*")[0])
    rate[:, :2] = 0  # TN-13 already has it removed from degree 1
    F -= (t - 2010)[:, None, None, None] * rate
    F -= F[(t >= 2004) & (t < 2010)].mean(0)
    return [s for s, k in zip(spans, keep) if k], t[keep], F[keep]


def remove_stripes(F, first=14, order=4, least=6):
    """Takes a quartic out of the even and the odd degrees of every order from `first` on (Swenson and Wahr 2006)."""
    out = F.copy()
    for m in range(first, L + 1):
        for start in (m, m + 1):
            n = np.arange(start, L + 1, 2)
            if len(n) >= least:
                Q, _ = np.linalg.qr(np.vander((n - n.mean()) / 10, order + 1))
                y = F[..., n, m]
                out[..., n, m] = y - (y @ Q) @ Q.T
    return out


def geoid_metres(F):
    """Coefficients of the height of the geoid above the WGS 84 ellipsoid, in metres."""
    D = F.copy()
    e2 = WGS_F * (2 - WGS_F)
    for k in range(1, 6):
        J = (-1) ** (k + 1) * 3 * e2**k / ((2 * k + 1) * (2 * k + 3)) * (1 - k + 5 * k * WGS_J2 / e2)
        D[0, 2 * k, 0] += J / np.sqrt(4 * k + 1) * (WGS_GM / GM) * (WGS_A / A) ** (2 * k)
    D[:, :2] = 0
    return D * A


def flat(F):
    """(..., 2, n, m) to one row of numbers: C(n,0), C(n,1), S(n,1), C(n,2), S(n,2), ... for each n."""
    parts = []
    for n in range(L + 1):
        parts.append(F[..., 0, n, :1])
        parts.append(np.stack([F[..., 0, n, 1:n + 1], F[..., 1, n, 1:n + 1]], -1).reshape(*F.shape[:-3], -1))
    return np.concatenate(parts, -1)


def at(F, lat, lon):
    P = legendre(np.radians([lat]))[:, :, 0]
    x = N * np.radians(lon)
    return float((F[0] * P * np.cos(x)).sum() + (F[1] * P * np.sin(x)).sum())


def ring_weights(radius_km):
    """Per degree, the mean over a circle of this radius over the value at its middle (Pellinen)."""
    x = np.cos(radius_km / RADIUS_KM)
    p = [1, x]
    for k in range(1, L + 1):
        p.append(((2 * k + 1) * x * p[k] - k * p[k - 1]) / (k + 1))
    return np.array([1] + [(p[k - 1] - p[k + 1]) / ((2 * k + 1) * (1 - x)) for k in range(1, L + 1)])


def ring_tonnes(W, lat, lon, radius_km):
    """Billions of tonnes of water inside a circle on the sphere, from a map in cm."""
    area = 2 * np.pi * RADIUS_KM**2 * (1 - np.cos(radius_km / RADIUS_KM))
    return at(W * ring_weights(radius_km)[None, :, None], lat, lon) * 1e-5 * area


def main(folder):
    files = [f for m in ("grace", "grace-fo") for f in sorted(glob.glob(f"{folder}/{m}/GSM-2*"))]
    F = np.array([read_field(f) for f in files])
    geoid = geoid_metres(F.mean(0))
    spans, t, change = monthly_change(folder, files, F)
    to_cm = GM / G / (4 * np.pi * A**2 * 1000) * 100 * (2 * N + 1) / (1 + LOVE) * gaussian(FILTER_KM)
    water = remove_stripes(change) * to_cm[None, None, :, None]
    units = np.round(flat(water) / STEP_CM)
    assert np.abs(units).max() < 32767, np.abs(units).max()

    os.makedirs(OUT, exist_ok=True)
    flat(geoid).astype("<f4").tofile(os.path.join(OUT, "geoid.bin"))
    units.astype("<i2").tofile(os.path.join(OUT, "water.bin"))
    json.dump({"degree": L, "stepCm": STEP_CM, "filterKm": FILTER_KM, "year": [round(float(x), 4) for x in t],
               "from": [str(a) for a, _ in spans], "to": [str(b - timedelta(1)) for _, b in spans]},
              open(os.path.join(OUT, "months.json"), "w"))

    # values the browser code has to reproduce
    points = [(3, 79), (-4, 149), (64, -19), (28, -70), (-4, -61), (90, 0), (-90, 0), (12.34, 56.78)]
    some = [0, 40, 100, 158, 200, len(t) - 1]
    rings = [(-4, -61, 1200), (73, -41, 1300), (42, 50.5, 600), (23, 10, 900)]
    json.dump({
        "geoid": [[a, b, at(geoid, a, b)] for a, b in points],
        "geoid10": [[a, b, at(geoid * (N <= 10)[None, :, None], a, b)] for a, b in points],
        "water": [[i, a, b, at(water[i], a, b)] for i in some for a, b in points],
        "rings": [[i, *r, ring_tonnes(water[i], *r)] for i in some for r in rings],
    }, open(os.path.join(HERE, "..", "tests", "reference.json"), "w"))
    print(len(t), "months", spans[0][0], "to", spans[-1][1], "largest", np.abs(units).max() * STEP_CM, "cm")


if __name__ == "__main__":
    main(sys.argv[1])
