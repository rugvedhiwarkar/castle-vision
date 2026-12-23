import { defaultDeps, whenConfigured, type PagesContext } from '../../../server/env'
import { readSavePart, writeSavePart } from '../../../server/saves'

const partOf = ({ params }: PagesContext): string => (typeof params.part === 'string' ? params.part : '')

export const onRequestGet = (context: PagesContext): Promise<Response> =>
  whenConfigured(context.env, (ready) => readSavePart(context.request, ready, defaultDeps(), partOf(context)))

export const onRequestPut = (context: PagesContext): Promise<Response> =>
  whenConfigured(context.env, (ready) =>
    writeSavePart(context.request, ready, defaultDeps(), partOf(context)),
  )
