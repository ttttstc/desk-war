"""What leaves each table, what stays, what comes. x and z as in the game (x to the right, z towards the player), a: turn in degrees."""
import real as T
TABLE = {
    'name': 'office',
    'plane': [1], 'legs': [2, 3, 21, 22], 'half': (.62, .388),
    'boards': [(-.575, .575, -.343, .343, 'x'), (-.62, -.575, -.39, .39, 'z'), (.575, .62, -.39, .39, 'z'), (-.575, .575, -.39, -.343, 'x'), (-.575, .575, .343, .39, 'x')],
    'keep': lambda c, lo, hi: c in (11, 12) or (c == 0 and not (hi[0] < -.345 and lo[2] > -.116) and not (hi[1] < .02 and lo[2] > .045)),
    'add': lambda: [
        (T.folder_a4(), .34, -.238, 86),
        (T.flags(), .378, -.254, -7, .0089),
        (T.labbook(), -.245, .25, 5),
        (T.mouse(), -.100, -.129, -18),
        (T.deli_stapler(), .192, .058, 9),
        (T.luckin(), .099, -.149, -16),
    ],
}
KIDS = {
    'name': 'dorm', 'plane': [1, 2, 3, 4, 5, 6], 'legs': [7, 8, 46, 47], 'half': (.65, .42),
    'boards': [(-.65, .65, -.42 + i * .14, -.28 + i * .14, 'x') for i in range(6)],
    'keep': lambda c, lo, hi: c in (0, 17, 45, 48),
    'add': lambda: [
        (T.fan(), .337, -.27, -23),
        (T.cube(), .123, -.018, 26),
        (T.labbook(), -.062, .257, 3),
        (T.noodle_bowl(), .338, .23, -14),
        (T.iced(), -.100, .080, 12),
        (T.qinzui(), -.063, -.255, -14),
        (T.buds(), .055, -.278, 12),
    ],
}
KITCHEN = {
    'name': 'cook', 'plane': [i for i in range(4, 144) if i in (4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 25, 37, 41, 47, 56, 57, 59, 61, 63, 64, 65, 66, 67, 69, 72, 73, 75, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 88, 89, 91, 98, 99, 102, 103, 104, 105, 106, 108, 109, 110, 112, 113, 115, 118, 119, 121, 122, 124, 126, 130, 132, 133, 134, 137, 139, 140, 141, 142, 143)],
    'legs': [0, 1, 2, 21, 22, 26, 28, 70, 71, 74, 76, 93, 94, 96, 100, 116, 117, 123, 127], 'half': (.76, .405),
    'boards': [(-.76, .76, -.40 + i * .05, -.35 + i * .05, 'x') for i in range(16)],
    'keep': lambda c, lo, hi: c in (3, 27, 31, 68),
    'add': lambda: [
        (T.supor(), .432, -.244, -8),
        (T.steamer(), -.305, -.287, 10),
        (T.haitian(), -.466, -.311, 12),
        (T.vinegar(), -.539, -.316, 10),
        (T.laoganma(), .002, -.053, 18),
        (T.board(), -.559, .235, 178),
        (T.garlic(), -.054, .255, 5),
        (T.chili(1), -.312, .298, -20),
        (T.chili(5), -.312, .256, -15),
        (T.ricebowl(), .406, .242, -50),
    ],
}
WORKSHOP = {
    'name': 'repair', 'plane': [1, 2, 3, 4, 5], 'legs': [6, 7, 70, 71], 'half': (.76, .42),
    'boards': [(-.76, .76, a, b, 'x') for a, b in ((-.42, -.255), (-.255, -.085), (-.085, .085), (.085, .255), (.255, .42))],
    'keep': lambda c, lo, hi: c not in (10, 11, 12, 13, 16, 18, 34, 48) and not (c == 15 and hi[0] < .045),
    'add': lambda: [
        (T.wd40(), -.33, -.25, 20),
        (T.packtape(), -.126, .013, 0),
        (T.courier(.212, .14, .114, 4), -.151, -.275, 6),
        (T.nanfu(), -.396, -.209, 9),
        (T.nanfu(), -.398, -.231, 9),
    ],
}
STORE = {
    'name': 'parcels', 'plane': [4], 'legs': [2, 19], 'half': (.80, .76), 'eye': 1.6, 'board_rough': .6,
    'boards': [(-.8, .8, -.76, .76, 'any')],
    'keep': lambda c, lo, hi: c in (1, 22) or c >= 72,
    'add': lambda: [
        (T.courier(.35, .25, .22, 1), -.224, -.515, 4),
        (T.courier(.24, .18, .13, 2), -.235, -.512, -6, .22),
        (T.courier(.30, .21, .18, 3), -.59, -.465, -10),
        (T.courier(.34, .24, .20, 5), .22, -.51, -6),
        (T.courier(.22, .17, .12, 6), .22, -.50, 6, .20),
        (T.courier(.24, .18, .15, 7), .564, -.46, 11),
        (T.courier(.20, .15, .10, 8), .327, .336, 12),
        (T.courier(.18, .13, .08, 9), -.276, .295, -14),
        (T.courier(.22, .14, .10, 12), -.126, -.088, 9),
        (T.packtape(), -.147, -.085, 0, .10),
        (T.packtape(), .181, .053, 0),
        (T.nongfu(), .294, -.27, 33),
    ],
}
SETS = {'table': TABLE, 'kids': KIDS, 'kitchen': KITCHEN, 'workshop': WORKSHOP, 'store': STORE}
