type AccessConfig = {
  ACCESS_TEAM_DOMAIN?: string
  ACCESS_AUDIENCE?: string
  ACCESS_OWNER_EMAIL?: string
}

type AccessKey = JsonWebKey & { kid?: string }
const cachedKeys = new Map<string, { expires: number; keys: AccessKey[] }>()

function decode(part: string) {
  if (!/^[\w-]+$/.test(part)) throw new Error('Invalid token encoding')
  return Uint8Array.from(atob(part.replace(/-/g, '+').replace(/_/g, '/')), (character) => character.charCodeAt(0))
}

async function signingKeys(issuer: string) {
  const cached = cachedKeys.get(issuer)
  if (cached && cached.expires > Date.now()) return cached.keys

  const response = await fetch(`${issuer}/cdn-cgi/access/certs`)
  if (!response.ok) throw new Error('Could not load Cloudflare Access signing keys')
  const { keys } = await response.json() as { keys?: AccessKey[] }
  if (!Array.isArray(keys)) throw new Error('Invalid Cloudflare Access signing keys')
  cachedKeys.set(issuer, { keys, expires: Date.now() + 5 * 60_000 })
  return keys
}

export async function isOwner(request: Request, env: AccessConfig) {
  const issuer = env.ACCESS_TEAM_DOMAIN
  const audience = env.ACCESS_AUDIENCE
  const email = env.ACCESS_OWNER_EMAIL?.trim().toLowerCase()
  const token = request.headers.get('Cf-Access-Jwt-Assertion')
  if (!issuer || !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer) || !audience || !email || !token || token.length > 8192) return false

  const segments = token.split('.')
  if (segments.length !== 3) return false
  const [headerPart, claimsPart, signaturePart] = segments
  const decoder = new TextDecoder()
  let header: { alg?: string; kid?: string }
  let claims: { iss?: string; aud?: string | string[]; email?: string; exp?: number; nbf?: number }
  let signature: Uint8Array<ArrayBuffer>
  try {
    header = JSON.parse(decoder.decode(decode(headerPart)))
    claims = JSON.parse(decoder.decode(decode(claimsPart)))
    signature = decode(signaturePart)
  } catch {
    return false
  }

  const now = Date.now() / 1000
  const audiences = Array.isArray(claims?.aud) ? claims.aud : [claims?.aud]
  if (header?.alg !== 'RS256' || typeof header.kid !== 'string' || claims?.iss !== issuer || !audiences.includes(audience)
    || typeof claims.email !== 'string' || claims.email.toLowerCase() !== email
    || typeof claims.exp !== 'number' || !Number.isFinite(claims.exp) || claims.exp <= now
    || (claims.nbf !== undefined && (typeof claims.nbf !== 'number' || !Number.isFinite(claims.nbf) || claims.nbf > now))) return false

  const key = (await signingKeys(issuer)).find((key) => key.kid === header.kid && key.kty === 'RSA')
  if (!key) return false
  const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }
  const publicKey = await crypto.subtle.importKey('jwk', key, algorithm, false, ['verify'])
  return crypto.subtle.verify(algorithm.name, publicKey, signature, new TextEncoder().encode(`${headerPart}.${claimsPart}`))
}
