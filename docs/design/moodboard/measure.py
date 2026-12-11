"""Measures the rendered boards. Throwaway design tooling (ARCH-04a), standard library only.

Reads each board.png (converted to BMP with macOS `sips`, into a temporary folder) and reports, for the
1280 px inbox crop: mean relative luminance, share of near-white pixels and share of saturated pixels.
These are proxies for glare and visual noise over a long shift, not a clinical measure of eye strain.

Usage: python3 measure.py
"""
import os
import struct
import subprocess
import tempfile

from directions import DIRECTIONS

HERE = os.path.dirname(os.path.abspath(__file__))
CROP = (24, 714, 1185, 1176)      # inbox crop on the board: left, top, right, bottom
WIDGET = (1201, 714, 1576, 1138)  # widget crop


def read_bmp(path):
    with open(path, 'rb') as f:
        data = f.read()
    off = struct.unpack_from('<I', data, 10)[0]
    w, h = struct.unpack_from('<ii', data, 18)
    bpp = struct.unpack_from('<H', data, 28)[0]
    step = bpp // 8
    stride = (w * step + 3) & ~3
    flip = h > 0
    h = abs(h)

    def px(x, y):
        row = (h - 1 - y) if flip else y
        i = off + row * stride + x * step
        return data[i + 2], data[i + 1], data[i]
    return w, h, px


def lin(c):
    c /= 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def measure(px, box):
    x0, y0, x1, y1 = box
    n = lum = white = sat = 0
    for y in range(y0, y1, 2):
        for x in range(x0, x1, 2):
            r, g, b = px(x, y)
            n += 1
            lum += 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
            if min(r, g, b) >= 250:
                white += 1
            mx, mn = max(r, g, b), min(r, g, b)
            if mx > 60 and (mx - mn) / mx > 0.5:
                sat += 1
    return lum / n * 100, white / n * 100, sat / n * 100


if __name__ == '__main__':
    tmp = tempfile.mkdtemp()
    print('%-28s %10s %12s %12s | widget lum' % ('direction', 'luminance', 'near-white', 'saturated'))
    for d in DIRECTIONS:
        png = os.path.join(HERE, d['folder'], 'board.png')
        bmp = os.path.join(tmp, d['key'] + '.bmp')
        subprocess.run(['sips', '-s', 'format', 'bmp', png, '--out', bmp], check=True, stdout=subprocess.DEVNULL)
        w, h, px = read_bmp(bmp)
        lum, white, sat = measure(px, CROP)
        wl, _, _ = measure(px, WIDGET)
        print('%-28s %9.1f%% %11.1f%% %11.2f%% | %.1f%%' % (d['name'], lum, white, sat, wl))
        os.remove(bmp)
    os.rmdir(tmp)
