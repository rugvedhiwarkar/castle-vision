import { defaultDeps, whenConfigured, type PagesContext } from '../../../server/env'
import { deleteSave } from '../../../server/saves'

export const onRequestDelete = ({ request, env }: PagesContext): Promise<Response> =>
  whenConfigured(env, (ready) => deleteSave(request, ready, defaultDeps()))
