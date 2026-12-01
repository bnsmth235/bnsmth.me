import { handlePhotographyRequest } from '../../photography/server/handler.ts'
import type { PhotographyEnv } from '../../photography/server/handler.ts'

export function onRequest(context: { request: Request; env: PhotographyEnv; next: () => Promise<Response> }) {
  return handlePhotographyRequest(context.request, context.env, () => context.next())
}
