import { currentAccount, deleteAccount } from '../../server/auth'
import { defaultDeps, whenConfigured, type PagesContext } from '../../server/env'

export const onRequestGet = ({ request, env }: PagesContext): Promise<Response> =>
  whenConfigured(env, (ready) => currentAccount(request, ready, defaultDeps()))

export const onRequestDelete = ({ request, env }: PagesContext): Promise<Response> =>
  whenConfigured(env, (ready) => deleteAccount(request, ready, defaultDeps()))
