"""
Builds Castle Vision's own piece set and wooden boards.

    python -P scripts/build-castle-set.py [output folder, default public]

Everything here is original: the pieces are the outlines written below, and the wood is
generated from seeded noise. No other set, photograph or board is read, so the artwork can
be used commercially without anyone's permission.

Output: pieces/castle/{w,b}{K,Q,R,B,N,P}.svg, boards/castle-*.webp and their thumbnails.
Requires Pillow and NumPy.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image

Point = tuple[float, float]
# One step of an outline: a line to one point, or a cubic curve through three.
Step = tuple[Point, ...]

VIEW = 50
CENTRE = VIEW / 2
# The part of the drawing that fills a square, with some of the square left free all round.
CROP = "-.75 -.75 51.5 51.5"

# --- Pieces -----------------------------------------------------------------------------

# A piece is a stack of parts, each shaded on its own, so collars and heads look round. Symmetrical parts are written as their right half, top centre to bottom centre.


def fmt(point: Point) -> str:
    return f"{point[0]:g} {point[1]:g}"


def mirror(point: Point) -> Point:
    return round(VIEW - point[0], 2), point[1]


def turned(top: float, *half: Step) -> str:
    """The closed outline of a symmetrical part: down its right side, up its left."""

    def command(step: Step) -> str:
        return ("L" if len(step) == 1 else "C") + " ".join(fmt(point) for point in step)

    start: Point = (CENTRE, top)
    ends = [start, *(step[-1] for step in half)]
    left = [
        # Reversed, a step ends where it began and passes its control points backwards.
        tuple(mirror(point) for point in (*reversed(step[:-1]), ends[index]))
        for index, step in reversed(list(enumerate(half)))
    ]
    return f"M{fmt(start)}" + "".join(command(step) for step in [*half, *left]) + "Z"


def ball(x: float, y: float, r: float) -> str:
    return f"M{x - r:g} {y:g}a{r:g} {r:g} 0 1 1 {2 * r:g} 0a{r:g} {r:g} 0 1 1 {-2 * r:g} 0Z"


# The round foot the king and queen stand on, seen a little from above, and its bands.
ROYAL_FOOT = turned(
    32.4,
    ((29.8, 32.4), (34.8, 32.8), (39, 33.8)),
    ((38.6, 36), (37.7, 37.2), (38, 39)),
    ((38.4, 40.8), (39.8, 41.6), (39.8, 43.4)),
    ((35.6, 46), (29.8, 46.4), (25, 46.4)),
)
ROYAL_BANDS = "M12.2 37.8C19.8 36 30.2 36 37.8 37.8M10.4 43.2C18 40.8 32 40.8 39.6 43.2"

KING_LOBE = "M25 34C24.6 25.4 27.6 14.6 35.6 14.6C41.4 14.6 45.4 18.6 45.4 23.6C45.4 28.6 41 30 39 33.8C34.4 34.2 29.4 34 25 34Z"
KING_LOBE_LEFT = "M25 34C25.4 25.4 22.4 14.6 14.4 14.6C8.6 14.6 4.6 18.6 4.6 23.6C4.6 28.6 9 30 11 33.8C15.6 34.2 20.6 34 25 34Z"

# Per piece, in the manner of printed chess diagrams: the parts, back to front, the thin lines
# drawn on them, and the marks filled in the colour of the lines.
PIECES: dict[str, tuple[list[str], str, str]] = {
    "P": (
        [
            turned(24.6, ((28.8, 24.6),), ((29.4, 32), (38.4, 33), (39, 45.8)), ((25, 45.8),)),
            turned(18.6, ((28.2, 18.6),), ((29.2, 21.4), (34, 21), (34.6, 25.6)), ((25, 25.6),)),
            ball(25, 13, 7.3),
        ],
        "",
        "",
    ),
    "R": (
        [
            turned(18, ((32.6, 18),), ((32.6, 34),), ((25, 34),)),
            turned(33, ((32.8, 33),), ((36.8, 37.2),), ((36.8, 41.6),), ((25, 41.6),)),
            turned(41, ((40, 41),), ((40, 45.8),), ((25, 45.8),)),
            turned(
                8.4,
                ((27.8, 8.4),),
                ((27.8, 11.2),),
                ((33, 11.2),),
                ((33, 8.4),),
                ((37.8, 8.4),),
                ((37.8, 15.4),),
                ((33, 19.6),),
                ((25, 19.6),),
            ),
        ],
        "M12.2 15.4H37.8M13.2 37.2H36.8",
        "",
    ),
    "B": (
        [
            turned(
                37,
                ((26, 41.6), (29.6, 41.8), (33.6, 40.6)),
                ((37.8, 39.4), (41.8, 39.8), (45.4, 41.2)),
                ((44, 45.6),),
                ((40.6, 44), (37.4, 44), (34, 45)),
                ((29.4, 46.4), (25.8, 45.4), (25, 42)),
            ),
            turned(29, ((30.8, 29),), ((31.4, 32.4), (32.6, 34.6), (33.4, 37)), ((31, 38.6), (28, 38.8), (25, 38.8))),
            ball(25, 6.6, 3),
            turned(
                9.2,
                ((28.6, 14), (35.8, 15.6), (35.8, 22)),
                ((35.8, 26), (32.6, 28), (31.2, 31)),
                ((29.2, 30.4), (27, 30.2), (25, 30.2)),
            ),
        ],
        "M25 38.8V42M17.4 35.6C22 34.2 28 34.2 32.6 35.6",
        "M24.1 17.4H25.9V20.8H29.2V22.5H25.9V25.9H24.1V22.5H20.8V20.8H24.1Z",
    ),
    "Q": (
        [
            turned(
                9,
                ((28.6, 26.6),),
                ((34.4, 9.8),),
                ((34.8, 27.4),),
                ((43.4, 14),),
                ((40.2, 28.6), (39.8, 31), (39, 33.8)),
                ((25, 33.8),),
            ),
            ROYAL_FOOT,
            *(ball(x, y, 2.8) for x, y in ((25, 6.4), (15.4, 7.3), (34.6, 7.3), (6.4, 11.4), (43.6, 11.4))),
        ],
        ROYAL_BANDS + "M9.8 28.2Q12.4 31.4 15.2 28.6Q18 30.6 20.2 27.8Q23 29.8 25 27.4Q27 29.8 29.8 27.8Q32 30.6 34.8 28.6Q37.6 31.4 40.2 28.2",
        "",
    ),
    "K": (
        [
            turned(12.2, ((28.6, 12.2), (30.2, 15.8), (28.8, 19.6)), ((27.6, 23), (25.6, 26.4), (25, 30))),
            KING_LOBE_LEFT,
            KING_LOBE,
            ROYAL_FOOT,
        ],
        ROYAL_BANDS,
        "M24.1 3.2H25.9V6H28.8V7.7H25.9V12.4H24.1V7.7H21.2V6H24.1Z",
    ),
    "N": (
        [
            # Facing left: up the chest and under the jaw, round the muzzle, over the ears and down the back.
            "M17.4 45.8C17.6 37.6 27.4 35.4 27.6 24.8C25.4 28 21.8 27.6 18.8 29.2C16.4 30.6 15.8 33.2 13.7 34.4L12.3 33.7"
            "C11.4 35.5 9 35.2 7.6 33.2C6 30.8 6.6 28.4 8.2 26C10 23.2 10.4 20.4 11.2 17.6C12 15 13.4 13.2 15.2 11.8"
            "C14.2 9.4 13.7 7 13.9 4.6C16.4 5.4 18.4 6.8 19.8 8.9C20.2 7.2 21.2 5.9 22.8 5C24.2 6.4 25 7.9 25.3 9.6"
            "C38 8.8 45.4 21.6 44.8 45.8Z",
        ],
        "M27.6 24.8C28.4 23.2 28.6 21.4 28.2 19.6M12.3 33.7C13.3 33.1 14.2 32.3 14.8 31.2M19.8 8.9C19.4 10 19.2 10.9 19.3 11.9",
        "M14.6 18.6C15.4 16.2 17.4 15.2 19.6 15.2C19.8 17.4 17.4 19.4 14.6 18.6Z"
        "M9.2 28.3C9.7 27 11 26.6 11.8 27.3C11.5 28.6 10.1 29.1 9.2 28.3Z",
    ),
}

# Per colour: gradient from the lit side, lines, the shade's colour and strength, the gleam's strength.
PALETTE = {
    "w": ("#fff5ea", "#ecd3bb", "#17110d", "0.4 0.24 0.14", 0.5, 0.8),
    "b": ("#6f6966", "#332e2c", "#0b0a09", "0 0 0", 0.6, 0.36),
}


def inner_edge(dx: float, dy: float, blur: float, colour: str, strength: float, name: str) -> str:
    """The band of a shape left bare by its own copy moved this way, as a soft light or shade."""
    red, green, blue = colour.split()
    return (
        f'<feOffset dx="{dx}" dy="{dy}" in="SourceAlpha"/><feGaussianBlur stdDeviation="{blur}"/>'
        f'<feComposite in="SourceAlpha" operator="out"/>'
        f'<feColorMatrix result="{name}" values="0 0 0 0 {red} 0 0 0 0 {green} 0 0 0 0 {blue} 0 0 0 {strength} 0"/>'
    )


# Faint fibres running through the pieces, as if they were turned from wood.
WOOD_GRAIN = (
    '<feTurbulence baseFrequency=".035 .75" numOctaves="3" seed="7"/>'
    '<feColorMatrix values="0 0 0 0 .22 0 0 0 0 .12 0 0 0 0 .06 .5 0 0 0 -.18"/>'
    '<feComposite in2="SourceAlpha" operator="in" result="w"/>'
)


def piece_svg(colour: str, name: str) -> str:
    lit, shaded, line, shade, shade_strength, gleam = PALETTE[colour]
    parts, details, solid = PIECES[name]
    marks = f'<path fill="{line}" stroke="none" d="{solid}"/>' if solid else ""
    lines = f'<path fill="none" stroke-width=".9" d="{details}"/>' if details else ""
    # The fill is shaded without its outline, so the outline keeps one clean colour.
    drawn = "".join(f'<path stroke="none" filter="url(#b)" d="{part}"/><path fill="none" d="{part}"/>' for part in parts)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" style="color-scheme:light only" viewBox="{CROP}">'
        f'<defs><linearGradient id="a" x1="10" x2="40" y1="8" y2="42" gradientUnits="userSpaceOnUse">'
        f'<stop stop-color="{lit}"/><stop offset="1" stop-color="{shaded}"/></linearGradient>'
        f'<filter id="b" width="{VIEW}" height="{VIEW}" x="0" y="0" color-interpolation-filters="sRGB" '
        f'filterUnits="userSpaceOnUse">'
        + inner_edge(-2.2, -0.9, 1.3, shade, shade_strength, "s")
        + inner_edge(1.3, 1, 0.6, "1 1 1", gleam, "g")
        + WOOD_GRAIN
        + '<feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="s"/><feMergeNode in="g"/><feMergeNode in="w"/></feMerge></filter></defs>'
        f'<g fill="url(#a)" stroke="{line}" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.1">'
        f"{drawn}{lines}{marks}</g></svg>\n"
    )


# --- Boards -----------------------------------------------------------------------------

BOARD = 1536
SQUARE = BOARD // 8
# Light and dark square colours. Black's pieces need the dark squares no darker than walnut's.
WOODS = {
    "castle-wood": ((197, 165, 113), (128, 86, 52)),
    "castle-oak": ((228, 204, 162), (170, 125, 78)),
    "castle-cherry": ((226, 190, 150), (152, 88, 60)),
    "castle-ash": ((214, 201, 180), (132, 112, 92)),
    "castle-walnut": ((206, 180, 144), (112, 79, 57)),
}


# Castle wood has a figure of its own: soft streaks that wander along the plank and bend round a knot
# here and there. For the light and the dark squares: how strong the streaks are, how strong the fine
# fibres, and how fast each of red, green and blue fades (blue fastest on the light wood, which
# turns it golden).
FIGURED = {
    "castle-wood": ((0.066, 0.040, (0.65, 1.0, 1.7)), (0.112, 0.072, (0.98, 1.0, 1.02))),
}


def noise(rng: np.random.Generator, across: int, along: int, squares: int = 1) -> np.ndarray:
    """Smooth noise over one square, or several side by side, about -1 to 1, with this many patches each way."""
    grid = Image.fromarray(rng.uniform(-1, 1, (along + 3, across * squares + 3)).astype(np.float32), "F")
    size = (SQUARE * (across * squares + 3) // across, SQUARE * (along + 3) // along)
    smooth = np.asarray(grid.resize(size, Image.Resampling.BICUBIC))
    y, x = (size[1] - SQUARE) // 2, (size[0] - SQUARE * squares) // 2
    return smooth[y : y + SQUARE, x : x + SQUARE * squares]


def plank(rng: np.random.Generator) -> np.ndarray:
    """How much lighter or darker the wood of one square is than its colour, pixel by pixel."""
    x = np.linspace(0, 1, SQUARE)[None, :]
    y = np.linspace(0, 1, SQUARE)[:, None]
    # A tree's rings are cones round its heart. Sawing them lengthways at some distance from
    # the heart gives straight grain, and close to it the arches of a flat-sawn plank.
    heart = rng.choice([-1, 1]) * rng.uniform(0.42, 1.9) + 0.5
    depth = rng.uniform(0.15, 0.5) + rng.uniform(-0.3, 0.3) * y
    radius = np.hypot(x - heart + 0.05 * noise(rng, 1, 2), depth) + 0.012 * noise(rng, 6, 2)
    growth = (radius * rng.uniform(9, 14) + rng.uniform()) % 1
    # Each year's wood darkens slowly, then ends sharply.
    late = growth**3 * np.clip((1 - growth) / 0.12, 0, 1)
    fibres = noise(rng, 96, 2) * 0.6 + noise(rng, 190, 5) * 0.4
    pores = np.clip(noise(rng, 150, 14) - 0.5, 0, None) * (0.5 + growth)
    sheen = noise(rng, 2, 2)
    grain = 0.025 - 0.17 * late + 0.075 * fibres - 0.22 * pores + 0.035 * sheen + rng.uniform(-0.03, 0.03)
    # The hairline where two squares meet.
    grain[[0, -1], :] -= 0.1
    grain[:, [0, -1]] -= 0.1
    return grain


def figure(rng: np.random.Generator) -> tuple[np.ndarray, np.ndarray]:
    """The streaks and the fine fibres of one figured square, each about -1 to 1."""
    x = np.linspace(0, 1, SQUARE)[None, :]
    y = np.linspace(0, 1, SQUARE)[:, None]
    # Where each point's grain comes from: the plank leans a little and its grain wanders.
    bend = rng.uniform(-0.07, 0.07) * y + rng.uniform(0.02, 0.08) * noise(rng, 1, 1) + 0.012 * noise(rng, 4, 3)
    if rng.random() < 0.3:
        # Grain parts round a knot.
        side, height = x - rng.uniform(0.15, 0.85), y - rng.uniform(0.1, 0.9)
        bend = bend - 0.9 * side * np.exp(-((side / 0.16) ** 2) - (height / 0.24) ** 2)
    source = np.clip((x + bend) * (SQUARE - 1), -SQUARE // 2, SQUARE * 3 // 2 - 2) + SQUARE // 2
    left = source.astype(int)
    part = source - left
    rows = np.arange(SQUARE)[:, None]

    def flowing(across: int, along: int) -> np.ndarray:
        """Noise twice as wide as the square, drawn out along the bent grain."""
        wide = noise(rng, across, along, squares=2)
        return wide[rows, left] * (1 - part) + wide[rows, left + 1] * part

    streaks = 0.65 * flowing(3, 1) + 0.75 * flowing(8, 1) + 0.9 * flowing(17, 1) + 0.8 * flowing(34, 2)
    # Heartwood darkens further than sapwood pales.
    streaks -= 0.35 * np.clip(streaks, 0, None)
    # Some squares are cut from plainer wood than others.
    streaks *= rng.uniform(0.7, 1.25)
    fibres = flowing(64, 5) + 0.9 * flowing(96, 14) + 0.45 * noise(rng, 96, 48) + 0.6 * noise(rng, 96, 96)
    return streaks, fibres


def wood_board(name: str, light: tuple[int, int, int], dark: tuple[int, int, int], seed: int) -> Image.Image:
    rng = np.random.default_rng(seed)
    board = np.zeros((BOARD, BOARD, 3))
    for row in range(8):
        for column in range(8):
            shade = (row + column) % 2
            colour = np.array((light, dark)[shade], dtype=float)
            if name in FIGURED:
                strength, fineness, fade = FIGURED[name][shade]
                streaks, fibres = figure(rng)
                grain = (strength * streaks + fineness * fibres)[..., None] * np.array(fade)
            else:
                # Darker grain is also warmer: blue fades faster than red.
                grain = plank(rng)[..., None] * np.array([0.9, 1.05, 1.25])
            board[row * SQUARE : (row + 1) * SQUARE, column * SQUARE : (column + 1) * SQUARE] = colour * (1 + grain)
    return Image.fromarray(np.clip(board, 0, 255).astype(np.uint8), "RGB")


def main() -> None:
    root = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / "public"
    pieces, boards = root / "pieces" / "castle", root / "boards"
    pieces.mkdir(parents=True, exist_ok=True)
    (boards / "thumbnails").mkdir(parents=True, exist_ok=True)
    for colour in PALETTE:
        for name in PIECES:
            (pieces / f"{colour}{name}.svg").write_text(piece_svg(colour, name), encoding="utf-8", newline="\n")
    for seed, (name, (light, dark)) in enumerate(WOODS.items(), start=1):
        board = wood_board(name, light, dark, seed)
        board.save(boards / f"{name}.webp", "WEBP", quality=86 if name in FIGURED else 80, method=6)
        # Like Lichess's thumbnails: the top-left light and dark squares.
        board.crop((0, 0, 2 * SQUARE, SQUARE)).resize((64, 32), Image.Resampling.LANCZOS).save(
            boards / "thumbnails" / f"{name}.webp", "WEBP", quality=90
        )
    print(f"Wrote {len(PALETTE) * len(PIECES)} pieces and {len(WOODS)} boards to {root}")


if __name__ == "__main__":
    main()
