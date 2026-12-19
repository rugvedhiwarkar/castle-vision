import type { TreeSpec } from '../tree/build'
import { VIENNA_TREES } from './vienna/trees'

/** Every course's move trees, by the course they belong to; drafts are written to its folder. */
export const TREES: readonly { courseId: string; spec: TreeSpec }[] = VIENNA_TREES.map((spec) => ({
  courseId: 'vienna',
  spec,
}))
