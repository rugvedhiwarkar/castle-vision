/**
 * The pictures a profile can wear instead of its initial. Ids are stored and synced, so they never change; each one's
 * picture is `avatars/<id>.webp`.
 */
export const AVATAR_GROUPS = [
  {
    title: 'Chess',
    avatars: [
      { id: 'king', label: 'King' },
      { id: 'queen', label: 'Queen' },
      { id: 'golem', label: 'Rook golem' },
      { id: 'bishop', label: 'Bishop' },
      { id: 'knight', label: 'Knight' },
      { id: 'squire', label: 'Squire' },
      { id: 'grandmaster', label: 'Grandmaster' },
      { id: 'hustler', label: 'Hustler' },
    ],
  },
  {
    title: 'Animals',
    avatars: [
      { id: 'owl', label: 'Owl' },
      { id: 'fox', label: 'Fox' },
      { id: 'bear', label: 'Bear' },
      { id: 'cat', label: 'Cat' },
      { id: 'tiger', label: 'Tiger' },
      { id: 'wolf', label: 'Wolf' },
      { id: 'raccoon', label: 'Raccoon' },
      { id: 'penguin', label: 'Penguin' },
    ],
  },
  {
    title: 'Characters',
    avatars: [
      { id: 'robot', label: 'Robot' },
      { id: 'wizard', label: 'Wizard' },
      { id: 'pirate', label: 'Pirate' },
      { id: 'astronaut', label: 'Astronaut' },
      { id: 'samurai', label: 'Samurai' },
      { id: 'viking', label: 'Viking' },
      { id: 'detective', label: 'Detective' },
      { id: 'professor', label: 'Professor' },
    ],
  },
] as const

export type AvatarId = (typeof AVATAR_GROUPS)[number]['avatars'][number]['id']

export const AVATAR_IDS: readonly AvatarId[] = AVATAR_GROUPS.flatMap(({ avatars }) =>
  avatars.map(({ id }) => id),
)
