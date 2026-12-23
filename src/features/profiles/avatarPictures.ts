import type { AvatarId } from './avatars'

const FILES = import.meta.glob<string>('./avatars/*.webp', { eager: true, query: '?url', import: 'default' })

/** The address of an avatar's picture; a test checks that every avatar has one. */
export const avatarPicture = (id: AvatarId): string | undefined => FILES[`./avatars/${id}.webp`]
