import { unlinkIdentity } from '../../../server/auth'
import { defaultDeps, whenConfigured, type PagesContext } from '../../../server/env'

export const onRequestPost = ({ request, env }: PagesContext): Promise<Response> =>
  whenConfigured(env, (ready) => unlinkIdentity(request, ready, defaultDeps()))
