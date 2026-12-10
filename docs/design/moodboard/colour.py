"""Colour maths for the ARCH-04a mood boards. Throwaway design tooling, standard library only.

- WCAG 2.2 contrast ratio (relative luminance, sRGB).
- Colour-blindness simulation: Machado, Oliveira and Fernandes (2009), severity 1.0, applied in
  linear RGB, for protanopia, deuteranopia and tritanopia.
- Colour difference: CIE76 Delta E in CIELAB (D65).

Run `python3 colour.py` to print every direction's contrast pairs and status-colour distances.
"""
import math


def _lin(c):
    c = c / 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def _gam(v):
    v = min(1.0, max(0.0, v))
    c = 12.92 * v if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055
    return int(round(c * 255))


def rgb(hexv):
    h = hexv.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def lum(hexv):
    r, g, b = (_lin(c) for c in rgb(hexv))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a, b):
    la, lb = lum(a), lum(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


CVD = {
    'protanopia': ((0.152286, 1.052583, -0.204868), (0.114503, 0.786281, 0.099216), (-0.003882, -0.048116, 1.051998)),
    'deuteranopia': ((0.367322, 0.860646, -0.227968), (0.280085, 0.672501, 0.047413), (-0.011820, 0.042940, 0.968881)),
    'tritanopia': ((1.255528, -0.076749, -0.178779), (-0.078411, 0.930809, 0.147602), (0.004733, 0.691367, 0.303900)),
}


def simulate(hexv, kind):
    if kind == 'normal':
        return '#' + hexv.lstrip('#').upper()
    m = CVD[kind]
    lin = [_lin(c) for c in rgb(hexv)]
    out = [sum(m[i][j] * lin[j] for j in range(3)) for i in range(3)]
    return '#%02X%02X%02X' % tuple(_gam(v) for v in out)


def lab(hexv):
    r, g, b = (_lin(c) for c in rgb(hexv))
    x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047
    y = 0.2126729 * r + 0.7151522 * g + 0.0721750 * b
    z = (0.0193339 * r + 0.1191920 * g + 0.9503041 * b) / 1.08883

    def f(t):
        return t ** (1 / 3) if t > 0.008856 else 7.787 * t + 16 / 116

    fx, fy, fz = f(x), f(y), f(z)
    return 116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)


def delta_e(a, b):
    return math.dist(lab(a), lab(b))


def chroma(hexv):
    _, a, b = lab(hexv)
    return math.hypot(a, b)


def badge_distance(p, q, kind):
    """Two badges are (text, fill). They can be told apart if either the text or the fill differs."""
    return max(delta_e(simulate(p[0], kind), simulate(q[0], kind)),
               delta_e(simulate(p[1], kind), simulate(q[1], kind)))


def min_status_distance(statuses, kind):
    """statuses: dict name -> (text hex, fill hex). Returns (distance, pair) for the closest pair."""
    names = list(statuses)
    best = None
    for i in range(len(names)):
        for j in range(i + 1, len(names)):
            d = badge_distance(statuses[names[i]], statuses[names[j]], kind)
            if best is None or d < best[0]:
                best = (d, names[i] + ' / ' + names[j])
    return best


if __name__ == '__main__':
    from directions import DIRECTIONS, pairs, extra_pairs, statuses
    for d in DIRECTIONS:
        print('==', d['key'], d['name'])
        for label, fg, bg, need in pairs(d) + extra_pairs(d):
            r = contrast(fg, bg)
            print('  %-34s %s on %s  %5.2f  %s' % (label, fg, bg, r, 'ok' if r >= need else 'UNDER %.1f' % need))
        for kind in ('normal', 'protanopia', 'deuteranopia', 'tritanopia'):
            dist, pair = min_status_distance(statuses(d), kind)
            print('  status min dE %-13s %5.1f  (%s)' % (kind, dist, pair))
        print('  neutral chroma: background %.1f, surface %.1f' % (chroma(d['t']['bg']), chroma(d['t']['surface'])))
