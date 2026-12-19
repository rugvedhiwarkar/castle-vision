import { signOut } from '../../../server/auth'
import { whenConfigured, type PagesContext } from '../../../server/env'

export const onRequestPost = ({ request, env }: PagesContext): Promise<Response> =>
  whenConfigured(env, () => signOut(request))
