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
# The part of the drawing that fills a square: a little inside it, so the pieces stand large.
CROP = "2 1.5 46 46"

# --- Pieces -----------------------------------------------------------------------------

# A piece is a stack of turned parts, each shaded on its own, so rings, collars and heads
# look round. Symmetrical parts are written as their right half, top centre to bottom centre.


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


def ring(top: float, bottom: float, reach: float) -> str:
    """A rounded ring reaching this far from the centre."""
    side = CENTRE + reach - 1
    bulge = side + 4 / 3  # A cubic's belly is three quarters of the way to its controls.
    return turned(top, ((side, top),), ((bulge, top), (bulge, bottom), (side, bottom)), ((CENTRE, bottom),))


def ball(x: float, y: float, r: float) -> str:
    return f"M{x - r:g} {y:g}a{r:g} {r:g} 0 1 1 {2 * r:g} 0a{r:g} {r:g} 0 1 1 {-2 * r:g} 0Z"


def base(reach: float) -> list[str]:
    return [ring(37.8, 41.2, reach - 1.6), ring(41.2, 45.4, reach)]


def crown_bands() -> list[str]:
    """The waist the king and queen share, under the crown."""
    waist = turned(
        32.6, ((35.4, 32.6),), ((35.2, 34.6), (35.8, 36.4), (37, 37.8)), ((CENTRE, 37.8),)
    )
    return [waist, ring(29.8, 33, 12.2), *base(13.6)]


KING_LOBE = "M25 30.4C24.6 23.4 26.2 17 32 15.4C37.8 13.9 43 17.2 43 22.2C43 26 39.2 27.6 36.8 30.4Z"
KING_LOBE_LEFT = "M25 30.4C25.4 23.4 23.8 17 18 15.4C12.2 13.9 7 17.2 7 22.2C7 26 10.8 27.6 13.2 30.4Z"

# Per piece: the parts, back to front, then the lines drawn on them.
PIECES: dict[str, tuple[list[str], str]] = {
    "P": (
        [
            turned(23.6, ((28.4, 23.6),), ((28.9, 29.6), (30.6, 34), (33.8, 37.8)), ((25, 37.8),)),
            *base(12.2),
            ball(25, 15.9, 6.5),
            ring(21.4, 24.6, 7.4),
        ],
        "",
    ),
    "R": (
        [
            turned(18, ((32, 18),), ((32.2, 26), (33, 32.6), (35.2, 37.8)), ((25, 37.8),)),
            *base(13.4),
            turned(15, ((36.4, 15),), ((35.8, 17.4), (34.6, 18.8), (32.4, 19.4)), ((25, 19.4),)),
            turned(
                7.6,
                ((28, 7.6),),
                ((28, 11),),
                ((31.9, 11),),
                ((31.9, 7.6),),
                ((37.4, 7.6),),
                ((37.4, 15.2),),
                ((25, 15.2),),
            ),
        ],
        "",
    ),
    "B": (
        [
            turned(31.4, ((28.4, 31.4),), ((29, 34.6), (31, 36.6), (34.6, 37.8)), ((25, 37.8),)),
            *base(12.8),
            ball(25, 7.4, 2.5),
            turned(9.6, ((29.8, 11.8), (34, 17), (34, 22.4)), ((34, 25.4), (32.4, 27.6), (30.2, 29)), ((25, 29),)),
            ring(28.6, 31.8, 7.8),
        ],
        "M30.8 14.2L25.4 21.6",
    ),
    "Q": (
        [
            turned(
                10.4, ((28.8, 23.2),), ((33.8, 11.2),), ((34.8, 24.4),), ((42.6, 15.2),), ((36.8, 30.6),), ((25, 30.6),)
            ),
            *(ball(x, y, 2.35) for x, y in ((25, 7.6), (15.9, 8.9), (34.1, 8.9), (6.8, 13.2), (43.2, 13.2))),
            *crown_bands(),
        ],
        "",
    ),
    "K": (
        [
            "M23.5 2.8H26.5L25.9 6.3L29.4 5.7V8.7L25.9 8.1L26.4 14H23.6L24.1 8.1L20.6 8.7V5.7L24.1 6.3Z",
            KING_LOBE_LEFT,
            KING_LOBE,
            turned(12.6, ((28, 12.6), (29.4, 15.2), (28.7, 18)), ((27.9, 21), (25.7, 23.4), (25, 27))),
            *crown_bands(),
        ],
        "",
    ),
    "N": (
        [
            # Head and neck, facing left.
            "M15.2 37.8C15.4 32.6 18.8 29.8 21.8 27.2C23.8 25.4 25 23.6 25.1 21.4C23.2 23.4 21 24.2 18.9 24.6"
            "C17.9 25 17.2 26.4 16.1 27.6C15.3 28.5 14.2 28.9 13 28.5L12.5 27.6L11.3 27.7C9.6 26.8 8.9 25.2 9.4 23.4"
            "C10.2 21.2 12.4 19.2 13.6 16.4C14.6 13.8 15.9 11.9 17.9 10.9C17.3 8.8 17.5 6.6 18.4 4.6"
            "C20.6 5.8 22 7.4 22.8 9.2C31.4 9 37.6 18 36.2 37.8Z",
            # The mane, in locks down the back of the neck.
            "M21.4 7.8C33 7 40.2 17.4 37 34.8C35.8 34.6 34.8 34 34.2 32.8C34.4 31.8 34.6 30.8 34.6 29.8"
            "C33.4 29.6 32.4 28.6 31.9 27.2C32.1 26 32.2 25.2 32 24.2C30.8 23.8 29.8 22.8 29.3 21.4"
            "C29.4 20.4 29.3 19.6 29 18.8C27.8 18.4 26.8 17.4 26.4 16.2C26.4 15.4 26.2 14.8 25.8 14.2"
            "C24 13.4 22.4 11 21.4 7.8Z",
            *base(13.2),
        ],
        "M25.1 21.4C26 20.2 26.2 18.8 25.7 17.6M12.5 27.6C13.4 27.2 14.1 26.6 14.6 25.7M15.8 15.4C16.8 13.8 18.6 13.4 20.2 14.2"
        "M33 16.6C35 20.4 35.8 24.4 35.9 28.6",
    ),
}
# Drawn solid, in the colour of the lines.
KNIGHT_MARKS = "M16.4 17C17 15.4 18.9 15 20 16C19.4 17.6 17.6 18 16.4 17ZM10.9 23.6C11.2 22.6 12.4 22.2 12.9 22.9C12.8 23.8 11.7 24.2 10.9 23.6Z"

# Per colour: gradient from the lit side, lines, the shade's colour and strength, the gleam's strength.
PALETTE = {
    "w": ("#fdf8ef", "#ead6ba", "#17110d", "0.4 0.25 0.12", 0.62, 0.9),
    "b": ("#75706d", "#37332f", "#0b0a09", "0 0 0", 0.68, 0.34),
}


def inner_edge(dx: float, dy: float, blur: float, colour: str, strength: float, name: str) -> str:
    """The band of a shape left bare by its own copy moved this way, as a soft light or shade."""
    red, green, blue = colour.split()
    return (
        f'<feOffset dx="{dx}" dy="{dy}" in="SourceAlpha"/><feGaussianBlur stdDeviation="{blur}"/>'
        f'<feComposite in="SourceAlpha" operator="out"/>'
        f'<feColorMatrix result="{name}" values="0 0 0 0 {red} 0 0 0 0 {green} 0 0 0 0 {blue} 0 0 0 {strength} 0"/>'
    )


def piece_svg(colour: str, name: str) -> str:
    lit, shaded, line, shade, shade_strength, gleam = PALETTE[colour]
    parts, details = PIECES[name]
    marks = f'<path fill="{line}" d="{KNIGHT_MARKS}"/>' if name == "N" else ""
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
        + '<feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="s"/><feMergeNode in="g"/></feMerge></filter></defs>'
        f'<g fill="url(#a)" stroke="{line}" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.05">'
        f"{drawn}{lines}{marks}</g></svg>\n"
    )


# --- Boards -----------------------------------------------------------------------------

BOARD = 1536
SQUARE = BOARD // 8
# Light and dark square colours. Black's pieces need the dark squares no darker than walnut's.
WOODS = {
    "castle-wood": ((198, 166, 114), (129, 87, 52)),
    "castle-oak": ((228, 204, 162), (170, 125, 78)),
    "castle-cherry": ((226, 190, 150), (152, 88, 60)),
    "castle-ash": ((214, 201, 180), (132, 112, 92)),
    "castle-walnut": ((206, 180, 144), (112, 79, 57)),
}


# Castle wood is richer than the rest: broad streaks of deeper colour run along its planks. For the
# light and the dark squares: how much of the plain grain shows, how strong the streaks are, and how
# fast each of red, green and blue fades in them (blue fastest on the light wood, which turns it golden).
STREAKS = {
    "castle-wood": ((0.55, 0.06, (0.3, 0.75, 1.5)), (0.9, 0.12, (0.95, 1.05, 1.25))),
}


def noise(rng: np.random.Generator, across: int, along: int) -> np.ndarray:
    """Smooth noise over one square, about -1 to 1, with this many patches each way."""
    grid = Image.fromarray(rng.uniform(-1, 1, (along + 3, across + 3)).astype(np.float32), "F")
    size = (SQUARE * (across + 3) // across, SQUARE * (along + 3) // along)
    smooth = np.asarray(grid.resize(size, Image.Resampling.BICUBIC))
    y, x = (size[1] - SQUARE) // 2, (size[0] - SQUARE) // 2
    return smooth[y : y + SQUARE, x : x + SQUARE]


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


def streaks(rng: np.random.Generator) -> np.ndarray:
    """Broad bands along the grain of one square, about -1 to 1, as uneven as real heartwood."""
    return noise(rng, 5, 1) * 0.9 + noise(rng, 13, 2) * 0.7 + noise(rng, 34, 3) * 0.35


def wood_board(name: str, light: tuple[int, int, int], dark: tuple[int, int, int], seed: int) -> Image.Image:
    rng = np.random.default_rng(seed)
    # Their own randomness, so that streaks never change the grain.
    streak_rng = np.random.default_rng(seed + 100)
    board = np.zeros((BOARD, BOARD, 3))
    for row in range(8):
        for column in range(8):
            shade = (row + column) % 2
            colour = np.array((light, dark)[shade], dtype=float)
            # Darker grain is also warmer: blue fades faster than red.
            grain = plank(rng)[..., None] * np.array([0.9, 1.05, 1.25])
            if name in STREAKS:
                plain, strength, fade = STREAKS[name][shade]
                grain = plain * grain + strength * streaks(streak_rng)[..., None] * np.array(fade)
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
        board.save(boards / f"{name}.webp", "WEBP", quality=80, method=6)
        # Like Lichess's thumbnails: the top-left light and dark squares.
        board.crop((0, 0, 2 * SQUARE, SQUARE)).resize((64, 32), Image.Resampling.LANCZOS).save(
            boards / "thumbnails" / f"{name}.webp", "WEBP", quality=90
        )
    print(f"Wrote {len(PALETTE) * len(PIECES)} pieces and {len(WOODS)} boards to {root}")


if __name__ == "__main__":
    main()
