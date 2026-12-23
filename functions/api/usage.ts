import { defaultDeps, whenConfigured, type PagesContext } from '../../server/env'
import { receiveUsage } from '../../server/usage'

export const onRequestPost = ({ request, env }: PagesContext): Promise<Response> =>
  whenConfigured(env, (ready) => receiveUsage(request, ready, defaultDeps()))
