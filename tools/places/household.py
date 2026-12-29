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
