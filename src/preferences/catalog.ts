/**
 * Board and piece artwork, as offered on Lichess. Files are fetched by
 * `npm run data:lichess` (scripts/fetch-lichess-assets.ts) into public/boards and
 * public/pieces; see public/pieces/LICENSES.md for attributions.
 */

export interface BoardTheme {
  id: string
  label: string
  /** Image in public/boards, scaled to cover the whole board. */
  file: string
  /** Small picker image in public/boards/thumbnails (`null`: reuse the full image). */
  thumbnail: string | null
  /** Coordinate colours: a label on a light square takes the dark square's colour, and vice versa. */
  coordOnLight: string
  coordOnDark: string
}

const board = (id: string, label: string, ext: string, onLight: string, onDark: string): BoardTheme => ({
  id,
  label,
  file: `${id}.${ext}`,
  thumbnail: ext === 'svg' ? null : `${id}.${ext}`,
  coordOnLight: onLight,
  coordOnDark: onDark,
})

/** Lichess's 2D boards, in Lichess's order (coordinate colours are Lichess's own), then our additions. */
export const BOARD_THEMES = [
  board('blue', 'Blue', 'png', '#788a94', '#dee3e6'),
  board('blue2', 'Blue 2', 'jpg', '#546f82', '#97b2c7'),
  board('blue3', 'Blue 3', 'jpg', '#315991', '#d9e0e6'),
  board('blue-marble', 'Blue marble', 'jpg', '#7c7f87', '#eae6dd'),
  board('canvas', 'Canvas', 'jpg', '#547388', '#d7daeb'),
  board('wood', 'Wood', 'jpg', '#9b4d0f', '#d8a45b'),
  board('wood2', 'Wood 2', 'jpg', '#6c5017', '#a38b5d'),
  board('wood3', 'Wood 3', 'jpg', '#755839', '#d0ceca'),
  board('wood4', 'Wood 4', 'jpg', '#7b5330', '#caaf7d'),
  board('maple', 'Maple', 'jpg', '#bc7944', '#e8ceab'),
  board('maple2', 'Maple 2', 'jpg', '#996633', '#e2c89f'),
  board('leather', 'Leather', 'jpg', '#c28e16', '#d1d1c9'),
  board('green', 'Green', 'png', '#6d8753', '#ffffdd'),
  board('brown', 'Brown', 'png', '#946f51', '#f0d9b5'),
  board('pink', 'Pink pyramid', 'png', '#ed7272', '#e8e9b7'),
  board('marble', 'Marble', 'jpg', '#4f644e', '#93ab91'),
  board('green-plastic', 'Green plastic', 'png', '#59935d', '#f2f9bb'),
  board('grey', 'Grey', 'jpg', '#7d7d7d', '#b8b8b8'),
  board('metal', 'Metal', 'jpg', '#727272', '#c9c9c9'),
  board('olive', 'Olive', 'jpg', '#6d6655', '#b8b19f'),
  board('newspaper', 'Newspaper', 'svg', '#8d8d8d', '#ffffff'),
  board('purple', 'Purple', 'png', '#7d4a8d', '#9f90b0'),
  board('purple-diag', 'Purple diagonal', 'png', '#957ab0', '#e5daf0'),
  board('ic', 'IC', 'png', '#c1c18e', '#ececec'),
  board('horsey', 'Horsey', 'jpg', '#946f51', '#f0d9b5'),
  // Not from Lichess: Screaming Brain Studios' 2D Chess Pack (CC0), see scripts/build-wood-set.py.
  board('sbs-wood', 'Wood 3D', 'webp', '#6b5550', '#e6dccb'),
] as const satisfies readonly BoardTheme[]

export type BoardThemeId = (typeof BOARD_THEMES)[number]['id']

/** Board ids used before the Lichess boards were adopted, mapped to their closest match. */
export const LEGACY_BOARD_THEMES: Readonly<Record<string, BoardThemeId>> = {
  ocean: 'blue3',
  coral: 'pink',
  graphite: 'grey',
  ice: 'blue',
}

/**
 * How a set may be shared:
 * - `free`: a licence that allows redistribution, compatible with this project.
 * - `non-commercial`: may be shared, but not used commercially (CC BY-NC-SA).
 * - `restricted`: personal use only or no licence given. Used locally but kept out of
 *   git (see .gitignore), so the repository can be published.
 */
export type Redistribution = 'free' | 'non-commercial' | 'restricted'

export interface PieceSet {
  id: string
  label: string
  author: string
  licence: string
  redistribution: Redistribution
  format: 'svg' | 'webp'
}

const set = (
  id: string,
  label: string,
  author: string,
  licence: string,
  redistribution: Redistribution,
  format: 'svg' | 'webp' = 'svg',
): PieceSet => ({ id, label, author, licence, redistribution, format })

const NC = 'CC BY-NC-SA 4.0'

/** Every Lichess piece set, in Lichess's order (licences from lila's COPYING.md), then our additions. */
export const PIECE_SETS = [
  set('cburnett', 'Cburnett', 'Colin M.L. Burnett', 'GPLv2+', 'free'),
  set('merida', 'Merida', 'Armando Hernandez Marroquin', 'GPLv2+', 'free'),
  set('alpha', 'Alpha', 'Eric Bentzen', 'Personal non-commercial use', 'restricted'),
  set('pirouetti', 'Pirouetti', 'pirouetti', 'AGPLv3+', 'free'),
  set('chessnut', 'Chessnut', 'Alexis Luengas', 'Apache 2.0', 'free'),
  set('chess7', 'Chess7', 'Style-7', 'Freeware', 'restricted'),
  set('reillycraig', 'Reilly Craig', 'Reilly Craig', 'No licence given', 'restricted'),
  set('companion', 'Companion', 'David L. Brown', 'Freeware', 'restricted'),
  set('riohacha', 'Riohacha', 'Unknown', 'No licence given', 'restricted'),
  set('kosal', 'Kosal', 'Kosal Sen', 'No licence given', 'restricted'),
  set('leipzig', 'Leipzig', 'Armando Hernandez Marroquin', 'Freeware', 'restricted'),
  set('fantasy', 'Fantasy', 'Maurizio Monge', 'MIT', 'free'),
  set('spatial', 'Spatial', 'Maurizio Monge', 'MIT', 'free'),
  set('celtic', 'Celtic', 'Maurizio Monge', 'MIT', 'free'),
  set('california', 'California', 'Jerry S.', NC, 'non-commercial'),
  set('caliente', 'Caliente', 'avi', NC, 'non-commercial'),
  set('pixel', 'Pixel', 'therealqtpi', 'AGPLv3+', 'free'),
  set('firi', 'Firi', 'James Faure', 'CC BY 4.0', 'free'),
  set('rhosgfx', 'RhosGFX', 'RhosGFX', 'CC0 1.0', 'free'),
  set('maestro', 'Maestro', 'sadsnake1', NC, 'non-commercial'),
  set('fresca', 'Fresca', 'sadsnake1', NC, 'non-commercial'),
  set('cardinal', 'Cardinal', 'sadsnake1', NC, 'non-commercial'),
  set('gioco', 'Gioco', 'sadsnake1', NC, 'non-commercial'),
  set('tatiana', 'Tatiana', 'sadsnake1', NC, 'non-commercial'),
  set('staunty', 'Staunty', 'sadsnake1', NC, 'non-commercial'),
  set('cooke', 'Cooke', 'fejfar', NC, 'non-commercial'),
  set('monarchy', 'Monarchy', 'slither77', NC, 'non-commercial', 'webp'),
  set('governor', 'Governor', 'Unknown', 'No licence given', 'restricted'),
  set('dubrovny', 'Dubrovny', 'sadsnake1', NC, 'non-commercial'),
  set(
    'shahi-ivory-brown',
    'Shahi ivory brown',
    'Tamer Karatekin',
    'Şahî font licence (no derivatives)',
    'restricted',
  ),
  set('icpieces', 'IC Pieces', 'sadsnake1', NC, 'non-commercial'),
  set('mpchess', 'MPChess', 'Maxime Chupin', 'GPLv3+', 'free'),
  set('kiwen-suwi', 'Kiwen suwi', 'neverRare', 'CC BY 4.0', 'free'),
  set('horsey', 'Horsey', 'cham, michael1241', NC, 'non-commercial'),
  set('anarcandy', 'Anarcandy', 'caderek', NC, 'non-commercial'),
  set('xkcd', 'xkcd', 'Randall Munroe', 'CC BY-NC-SA 2.5', 'non-commercial'),
  set('papercut', 'Papercut', 'Nikolay Anzarov', 'CC BY 4.0', 'free'),
  set('totoy', 'Totoy', 'Kosal Sen', 'CC BY 4.0', 'free'),
  set('minimal-warmth', 'Minimal warmth', 'blunder_reign', NC, 'non-commercial'),
  set('letter', 'Letter', 'usolando', 'AGPLv3+', 'free'),
  set('disguised', 'Disguised', 'danegraphics', NC, 'non-commercial'),
  set('shapes', 'Shapes', 'flugsio', 'CC BY-SA 4.0', 'free'),
  set('mono', 'Mono', 'Thibault Duplessis, Colin M.L. Burnett', 'GPLv2+', 'free'),
  // Not from Lichess: rendered wooden pieces from Screaming Brain Studios' 2D Chess Pack.
  set('sbs-wood', 'Wood 3D', 'Screaming Brain Studios', 'CC0 1.0', 'free', 'webp'),
] as const satisfies readonly PieceSet[]

export type PieceSetId = (typeof PIECE_SETS)[number]['id']

/** The sets a build may offer: a shared build leaves out those licensed for personal use only. */
export const offeredPieceSets = (shared: boolean): readonly (typeof PIECE_SETS)[number][] =>
  shared ? PIECE_SETS.filter((piece) => piece.redistribution !== 'restricted') : PIECE_SETS
