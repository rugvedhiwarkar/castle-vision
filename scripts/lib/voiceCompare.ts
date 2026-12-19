/**
 * The listening page of `npm run voice:compare`: one chapter's bubbles recorded one per request
 * (as lessons play them today) beside the same bubbles recorded together, to judge by ear
 * whether grouping keeps the voice.
 */

export interface CompareBubble {
  text: string
  /** The clip recorded one bubble per request, if there is one. */
  alone?: string
  /** The clip cut from a group, if there is one. */
  together?: string
  /** The clip failed the word check, so this bubble was spoken again on its own. */
  respoken?: boolean
}

export interface ComparePage {
  chapter: string
  groupSize: number
  requests: number
  /** Why the recording stopped early, if it did. */
  problem?: string
  bubbles: readonly CompareBubble[]
}

const escape = (text: string): string =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')

const audio = (file: string | undefined): string =>
  file
    ? `<audio controls preload="none" src="${escape(file)}"></audio>`
    : '<p class="missing">Not recorded yet</p>'

/** The whole page, self-contained apart from its audio files. */
export function comparePageHtml({ chapter, groupSize, requests, problem, bubbles }: ComparePage): string {
  const again = bubbles.filter((bubble) => bubble.respoken).length
  const rows = bubbles
    .map(
      (bubble, index) =>
        `<tr><th scope="row">${index + 1}</th><td class="text">${escape(bubble.text)}` +
        `${bubble.respoken ? '<p class="note">Failed the word check, so it was spoken again on its own.</p>' : ''}</td>` +
        `<td class="alone">${audio(bubble.alone)}</td><td class="together">${audio(bubble.together)}</td></tr>`,
    )
    .join('\n')
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Voice comparison</title>
<style>
body{font:16px system-ui;margin:2rem auto;padding:0 1rem;max-width:1100px;background:#26282b;color:#e4e2d8}
table{width:100%;border-collapse:collapse}th,td{padding:.6rem;border-top:1px solid #4a4c50;text-align:left;vertical-align:top}
audio{width:100%;min-width:190px}button{font:inherit;padding:.5rem .9rem;margin:0 .5rem .5rem 0;cursor:pointer}
.missing,.problem{color:#e8ae68}.note{margin:.3rem 0 0;font-size:.85rem;color:#e8ae68}.lead{color:#c2c0b6}
@media (max-width:720px){table,tbody,tr,th,td{display:block}thead{display:none}th{border:0;padding-bottom:0}td{border:0}}
</style>
<h1>Voice comparison: ${escape(chapter)}</h1>
<p class="lead">The same bubbles, recorded two ways. Listen for whether the tone stays natural and whether any bubble
starts or ends too abruptly. Together mode used ${requests} ${requests === 1 ? 'request' : 'requests'}, up to
${groupSize} bubbles each; ${again} ${again === 1 ? 'bubble was' : 'bubbles were'} spoken again after the word check.</p>
${problem ? `<p class="problem">${escape(problem)}</p>` : ''}
<p><button type="button" data-play="alone">Play one at a time</button><button type="button" data-play="together">Play together version</button></p>
<table><thead><tr><th>#</th><th>Text</th><th>One per request</th><th>Together</th></tr></thead><tbody>
${rows}
</tbody></table>
<script>
for (const button of document.querySelectorAll('[data-play]')) {
  button.addEventListener('click', async () => {
    for (const other of document.querySelectorAll('audio')) other.pause()
    for (const clip of document.querySelectorAll('td.' + button.dataset.play + ' audio')) {
      clip.currentTime = 0
      await new Promise((done) => { clip.onended = done; clip.onpause = done; clip.play() })
      await new Promise((done) => setTimeout(done, 500))
    }
  })
}
</script></html>
`
}
