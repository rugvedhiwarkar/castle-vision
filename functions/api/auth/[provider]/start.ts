import { startSignIn } from '../../../../server/auth'
import { defaultDeps, whenConfigured, type PagesContext } from '../../../../server/env'

export const onRequestGet = ({ request, env, params }: PagesContext): Promise<Response> =>
  whenConfigured(env, (ready) => startSignIn(request, ready, defaultDeps(), String(params['provider'])))
