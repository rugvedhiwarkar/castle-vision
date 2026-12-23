import { defaultDeps, whenConfigured, type PagesContext } from '../../../server/env'
import { ownerStats } from '../../../server/ownerStats'

export const onRequestGet = ({ request, env }: PagesContext): Promise<Response> =>
  whenConfigured(env, (ready) => ownerStats(request, ready, defaultDeps()))
