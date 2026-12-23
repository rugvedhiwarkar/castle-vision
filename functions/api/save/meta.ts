import { defaultDeps, whenConfigured, type PagesContext } from '../../../server/env'
import { saveMeta } from '../../../server/saves'

export const onRequestGet = ({ request, env }: PagesContext): Promise<Response> =>
  whenConfigured(env, (ready) => saveMeta(request, ready, defaultDeps()))
