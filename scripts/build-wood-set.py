"""
Builds the "Wood (3D)" board and piece set from Screaming Brain Studios' 2D Chess Pack
(CC0 1.0, https://opengameart.org/content/2d-chess-pack).

    python -P scripts/build-wood-set.py <path to the unzipped pack>

The pack ships piece sprite sheets (4 x 4 tiles of 128 px, several views per piece) on a
solid background without transparency, and a wooden board top. This script:

- cuts out one view per piece (the knight facing left, as is conventional),
- removes the background by flood fill from the tile edges, with a soft anti-aliased
  edge and the background colour unmixed from edge pixels (no dark or teal fringe),
- places every piece on a common baseline at a common scale, so relative heights match,
- crops the board top to its 8 x 8 squares and mirrors it so a8 is a light square.

Output: public/pieces/sbs-wood/{w,b}{K,Q,R,B,N,P}.webp, public/boards/sbs-wood.webp and
public/boards/thumbnails/sbs-wood.webp. Requires Pillow and NumPy.
"""

import sys
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

TILE = 128
OUT = 160
# (row, column) of the view used for each piece in the 4 x 4 sheets.
CELLS = {"B": (0, 0), "N": (1, 0), "K": (2, 0), "Q": (2, 2), "R": (2, 3), "P": (3, 0)}
# Background distance (0-441) below which a pixel is background, and the soft edge above it.
HARD, SOFT = 28.0, 70.0
# The king fills this much of the square's height. Smaller pieces are scaled up a little
# relative to it (height ratio ** SIZE_EXPONENT), as in 2D sets, so pawns stay legible.
KING_HEIGHT = 0.96
SIZE_EXPONENT = 0.55
BASELINE = 0.97
# Tone per colour, so dark pieces stand out on dark squares: brightness and contrast.
TONE = {"w": (1.06, 1.08), "b": (0.62, 1.25)}
SHADOW_OPACITY = 0.35


def cut_out(tile: np.ndarray) -> np.ndarray:
    """RGBA tile with the background (connected to the border) made transparent."""
    rgb = tile.astype(np.float64)
    background = np.median(np.concatenate([rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]]), axis=0)
    distance = np.linalg.norm(rgb - background, axis=2)

    # Flood fill from the border through background-like pixels, so dark shading inside
    # a piece is never mistaken for background.
    height, width = distance.shape
    outside = np.zeros((height, width), dtype=bool)
    queue = deque((y, x) for y in range(height) for x in (0, width - 1))
    queue.extend((y, x) for x in range(width) for y in (0, height - 1))
    while queue:
        y, x = queue.popleft()
        if outside[y, x] or distance[y, x] >= SOFT:
            continue
        outside[y, x] = True
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < height and 0 <= nx < width and not outside[ny, nx]:
                queue.append((ny, nx))

    alpha = np.ones((height, width))
    edge = outside & (distance > HARD)
    alpha[outside & ~edge] = 0.0
    alpha[edge] = (distance[edge] - HARD) / (SOFT - HARD)

    # Unmix the background from partially transparent pixels: c = a*fg + (1-a)*bg.
    safe = np.clip(alpha, 1e-3, 1.0)[..., None]
    colour = np.where(alpha[..., None] < 1.0, (rgb - (1 - safe) * background) / safe, rgb)
    rgba = np.dstack([np.clip(colour, 0, 255), alpha * 255]).astype(np.uint8)
    return rgba


def bounding_box(rgba: np.ndarray) -> tuple[int, int, int, int]:
    ys, xs = np.nonzero(rgba[..., 3] > 8)
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


def build_pieces(sheet_path: Path, colour: str, out_dir: Path) -> None:
    sheet = np.asarray(Image.open(sheet_path).convert("RGB"))
    pieces = {}
    for name, (row, col) in CELLS.items():
        tile = sheet[row * TILE : (row + 1) * TILE, col * TILE : (col + 1) * TILE]
        rgba = cut_out(tile)
        x0, y0, x1, y1 = bounding_box(rgba)
        pieces[name] = Image.fromarray(rgba[y0:y1, x0:x1], "RGBA")

    king = pieces["K"].height
    brightness, contrast = TONE[colour]
    for name, piece in pieces.items():
        target = OUT * KING_HEIGHT * (piece.height / king) ** SIZE_EXPONENT
        scale = target / piece.height
        size = (max(1, round(piece.width * scale)), max(1, round(piece.height * scale)))
        resized = piece.resize(size, Image.Resampling.LANCZOS)
        rgb, alpha = resized.convert("RGB"), resized.getchannel("A")
        rgb = ImageEnhance.Contrast(ImageEnhance.Brightness(rgb).enhance(brightness)).enhance(contrast)
        toned = Image.merge("RGBA", (*rgb.split(), alpha))

        canvas = Image.new("RGBA", (OUT, OUT), (0, 0, 0, 0))
        left = (OUT - resized.width) // 2
        top = max(0, round(OUT * BASELINE) - resized.height)
        # A soft contact shadow below and behind the piece separates it from the board.
        shadow = Image.new("RGBA", (OUT, OUT), (0, 0, 0, 0))
        shadow_alpha = alpha.point(lambda value: round(value * SHADOW_OPACITY))
        shadow.paste(Image.new("RGBA", resized.size, (0, 0, 0, 255)), (left + 2, top + 3), shadow_alpha)
        canvas.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(3)))
        canvas.alpha_composite(toned, (left, top))
        canvas.save(out_dir / f"{colour}{name}.webp", "WEBP", quality=92, method=6)


def build_board(top_path: Path, boards_dir: Path) -> None:
    top = Image.open(top_path).convert("RGB")
    board = top.crop((0, 0, 512, 512)).transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    board.save(boards_dir / "sbs-wood.webp", "WEBP", quality=90, method=6)
    # Lichess-style thumbnail: the top-left light and dark squares.
    board.crop((0, 0, 128, 64)).resize((64, 32), Image.Resampling.LANCZOS).save(
        boards_dir / "thumbnails" / "sbs-wood.webp", "WEBP", quality=90
    )


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    pack = Path(sys.argv[1]) / "Top Down"
    root = Path(__file__).resolve().parent.parent
    pieces_dir = root / "public" / "pieces" / "sbs-wood"
    boards_dir = root / "public" / "boards"
    pieces_dir.mkdir(parents=True, exist_ok=True)
    (boards_dir / "thumbnails").mkdir(parents=True, exist_ok=True)

    build_pieces(pack / "Pieces" / "White" / "White - Wood 1 128x128.png", "w", pieces_dir)
    build_pieces(pack / "Pieces" / "Black" / "Black - Wood 1 128x128.png", "b", pieces_dir)
    build_board(pack / "Boards" / "Tops" / "Top - Wood TD 512x520.png", boards_dir)
    print(f"Wrote 12 pieces to {pieces_dir} and the board to {boards_dir}")


if __name__ == "__main__":
    main()
