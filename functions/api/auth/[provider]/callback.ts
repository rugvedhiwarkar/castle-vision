import { finishSignIn } from '../../../../server/auth'
import { defaultDeps, whenConfigured, type PagesContext } from '../../../../server/env'

export const onRequestGet = ({ request, env, params }: PagesContext): Promise<Response> =>
  whenConfigured(env, (ready) => finishSignIn(request, ready, defaultDeps(), String(params['provider'])))
