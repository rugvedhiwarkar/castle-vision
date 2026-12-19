import type { BasicsExercise } from './exercises'
import type { AnswerDetail, Outcome } from './run'

/** What the coach says after each answer in the beginners' practice: short, warm, and always why. */

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`

const listed = (count: number, what: string): string =>
  count === 0 ? '' : `${plural(count, 'square')} ${what}`

export function remarkFor(exercise: BasicsExercise, outcome: Outcome, detail: AnswerDetail): string {
  switch (detail.kind) {
    case 'path':
      return outcome === 'right'
        ? `Done in ${plural(detail.moves, 'move')}. That’s the fewest there are.`
        : `Done, in ${plural(detail.moves, 'move')}. It can be done in ${detail.fewest}: try again and see if you can find the shortcut.`
    case 'squares': {
      if (outcome === 'right')
        return detail.answer.length === 1
          ? 'Right, that’s the one.'
          : `All ${detail.answer.length}, and nothing extra. Well done.`
      const missed = detail.answer.filter((square) => !detail.tapped.includes(square)).length
      const extra = detail.tapped.filter((square) => !detail.answer.includes(square)).length
      if (detail.answer.length === 1) return `Not that one. The right square is shaded green.`
      const parts = [listed(missed, 'missed, shaded green'), listed(extra, 'too many, in red')].filter(
        Boolean,
      )
      return `Nearly. ${parts.join(', and ')}.`
    }
    case 'yesno': {
      const reason = exercise.kind === 'yesno' ? exercise.reason : ''
      const said = detail.choice ? 'Yes' : 'No'
      return outcome === 'right' ? `${said}, right. ${reason}` : `Not this time. ${reason}`
    }
    case 'move': {
      const explanation = exercise.kind === 'move' ? exercise.explanation : ''
      return outcome === 'right'
        ? `Yes! ${explanation}`
        : `Not that one. My arrow shows a move that works. ${explanation}`
    }
  }
}

/** The coach's line while an exercise waits for the player. */
export function waitingRemark(exercise: BasicsExercise): string {
  switch (exercise.kind) {
    case 'reach':
      return 'Move the piece to the shaded square. Count your moves: fewer is better.'
    case 'capture':
      return 'Take every black piece. They never move, so plan your route.'
    case 'squares':
      return 'Tap a square to choose it, tap again to change your mind.'
    case 'yesno':
      return 'Look carefully before you answer.'
    case 'move':
      return 'Take your time. Look at every move of the piece you choose.'
  }
}
