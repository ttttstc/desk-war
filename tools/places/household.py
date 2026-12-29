"""Rectify openly licensed photos for real.py. See art/CREDITS.md for originals."""
from pathlib import Path
import sys

import cv2
import numpy as np

ART = Path(__file__).with_name('art')


def rectify(folder):
    def photo(name):
        return cv2.imdecode(np.fromfile(folder / (name + '.jpg'), np.uint8), cv2.IMREAD_COLOR)

    def save(name, pixels):
        cv2.imencode('.jpg', np.clip(pixels, 0, 255).astype(np.uint8),
                     [cv2.IMWRITE_JPEG_QUALITY, 94])[1].tofile(ART / (name + '.jpg'))

    def sample(name, x, y):
        return cv2.remap(photo(name), x.astype('f'), y.astype('f'), cv2.INTER_CUBIC)

    # MJ-120Da. Rotate each photographed key face independently to keep the
    # legend centred on the bevel. The left edge of the zero is out of frame,
    # so use the first numeral on the adjacent double-zero key.
    calc = photo('calculator')
    centres = [
        [(165,401), (309,454), (435,504), (563,550), (699,599), (826,646)],
        [(136,475), (279,526), (409,575), (540,623), (680,676), (805,716)],
        [(93,572), (247,623), (378,672), (503,717), (645,768), (772,811)],
        [(54,678), (201,727), (339,773), (469,821), (609,870), (738,915)],
        [(22,777), (164,832), (300,877), (432,920), (550,1032), (703,1019)],
        [(101,934), (119,941), (258,988), (393,1035), (550,1032), (672,1125)]]
    def crop(cx, cy, w, h, width=128, height=96):
        y, x = np.mgrid[-.5:.5:complex(height), -.5:.5:complex(width)]
        a = np.radians(20)
        u = cx + w*x*np.cos(a) - h*y*np.sin(a)
        v = cy + h*y*np.cos(a) + w*x*np.sin(a)
        return cv2.remap(calc, u.astype('f'), v.astype('f'), cv2.INTER_CUBIC,
                         borderMode=cv2.BORDER_REPLICATE)

    keys = []
    for r, row in enumerate(centres):
        cells = []
        for c, (x, y) in enumerate(row):
            w, h = (105, 47) if r < 2 else (104, 78)
            if r == 5 and c == 0:
                cell = crop(x, y, 41, h, 50)
                cell = cv2.copyMakeBorder(cell, 0, 0, 39, 39, cv2.BORDER_REPLICATE)
            else:
                cell = crop(x, y, w, 170 if c == 4 and r >= 4 else h)
            if r == 4 and c == 0:
                # Restore the clipped left leg from the visible half of A.
                cell[:69, :33] = cell[:69, 33:66][:, ::-1]
                cell[:69, :9] = cell[:69, 11:12]
                cell[69:, :53] = cell[69:, 53:54]
            cells.append(cell)
        keys.append(np.hstack(cells))
    keys.append(np.hstack([crop(357, 72, 205, 52, 384), crop(872, 269, 145, 35, 384)]))
    save('casio', np.vstack(keys))

    save('gridpaper', photo('notepad'))

    # The can's base curves down at the centre, a little more than its shoulder.
    v, a = np.mgrid[0:1:496j, -1.37:1.37:292j]
    body = sample('wd40cn', 178.2 + 57 * np.sin(a),
                  168 + 274*v - (1.8 + 9*v)*(1 - np.cos(a)))
    save('wd40', body * (1 + .18*np.sin(a)**2)[..., None])

    # The central undamaged strip of the AA wrapper. Neither end of the
    # photographed cell is used. Rotate to put its axis along the V coordinate.
    v, a = np.mgrid[0:1:800j, -.98:1.06:256j]
    x = 203 + v*592 - 7*np.sin(a)**2
    y = 248 - v*14 - (85 - v*5)*np.sin(a)
    wrap = sample('nanfu1', 3.4*x, 3.4*y).astype('f')
    save('nanfu', np.rot90((wrap - 13) * np.clip(2.78 - 1.32*np.sin(a), 1.35, 4)[..., None], 2))

    # Sample kraft below the fingers, well away from the address label. Remove
    # the broad gradient, keeping the actual fibre and compression marks.
    quad = np.float32([(780, 1125), (2220, 1190), (2220, 2255), (780, 2160)])
    target = np.float32([(0, 0), (768, 0), (768, 544), (0, 544)])
    board = cv2.warpPerspective(photo('ship'), cv2.getPerspectiveTransform(quad, target),
                                (768, 544), flags=cv2.INTER_CUBIC).astype('f')
    avg = cv2.GaussianBlur(board, (0, 0), 66)
    save('kraft', (board - avg)*1.24 + np.float32([102, 154, 192]))


if __name__ == '__main__':
    rectify(Path(sys.argv[1]))
