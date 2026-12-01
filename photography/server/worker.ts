import { handlePhotographyRequest } from './handler.ts'
import type { PhotographyEnv } from './handler.ts'

export default {
  fetch(request: Request, env: PhotographyEnv & { ASSETS: { fetch(request: Request): Promise<Response> } }) {
    return handlePhotographyRequest(request, env, () => env.ASSETS.fetch(request))
  },
}
