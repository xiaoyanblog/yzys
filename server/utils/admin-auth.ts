import type { H3Event } from 'h3'
import { Buffer } from 'node:buffer'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { env } from 'node:process'

const adminSessionCookie = 'gss_admin_session'
const sessionMaxAge = 60 * 60 * 24 * 7

function isLocalRequest(event: H3Event) {
	const host = getRequestHost(event).split(':')[0]
	return ['localhost', '127.0.0.1', '[::1]', '::1'].includes(host)
}

function secureEqual(a: string, b: string) {
	const left = Buffer.from(a)
	const right = Buffer.from(b)
	return left.length === right.length && timingSafeEqual(left, right)
}

function credentials() {
	return {
		password: env.GSS_ADMIN_PASSWORD || env.ADMIN_PASSWORD || '',
		username: env.GSS_ADMIN_USER || env.ADMIN_USER || 'admin',
	}
}

function sessionSecret() {
	const { password } = credentials()
	return env.GSS_ADMIN_SESSION_SECRET || password
}

function sign(value: string) {
	return createHmac('sha256', sessionSecret()).update(value).digest('base64url')
}

function rejectUnauthorized() {
	throw createError({
		statusCode: 401,
		statusMessage: 'Authentication required.',
	})
}

export function hasAdminPassword(event?: H3Event) {
	const { password } = credentials()
	if (password)
		return true

	return Boolean(event && env.NODE_ENV !== 'production' && isLocalRequest(event))
}

export function verifyAdminCredentials(username: string, password: string) {
	const expected = credentials()
	if (!expected.password)
		return false

	return secureEqual(username, expected.username) && secureEqual(password, expected.password)
}

export function createAdminSession(event: H3Event, username: string) {
	const payload = Buffer.from(JSON.stringify({
		exp: Date.now() + sessionMaxAge * 1000,
		u: username,
	}), 'utf8').toString('base64url')

	const token = `${payload}.${sign(payload)}`
	setCookie(event, adminSessionCookie, token, {
		httpOnly: true,
		maxAge: sessionMaxAge,
		path: '/',
		sameSite: 'lax',
		secure: getRequestURL(event).protocol === 'https:',
	})
}

export function clearAdminSession(event: H3Event) {
	deleteCookie(event, adminSessionCookie, { path: '/' })
}

export function isAdminAuthenticated(event: H3Event) {
	if (!hasAdminPassword(event))
		return true

	const token = getCookie(event, adminSessionCookie)
	if (!token)
		return false

	const [payload, signature] = token.split('.')
	if (!payload || !signature || !secureEqual(signature, sign(payload)))
		return false

	try {
		const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { exp?: number, u?: string }
		const { username } = credentials()
		return data.u === username && typeof data.exp === 'number' && data.exp > Date.now()
	}
	catch {
		return false
	}
}

export function assertAdminEditor(event: H3Event) {
	if (isAdminAuthenticated(event))
		return

	// Keep Basic Auth as a non-browser fallback for scripts and curl.
	const authorization = getHeader(event, 'authorization') || ''
	if (!authorization.toLowerCase().startsWith('basic '))
		rejectUnauthorized()

	const decoded = Buffer.from(authorization.slice(6), 'base64').toString('utf8')
	const separator = decoded.indexOf(':')
	if (separator < 0)
		rejectUnauthorized()

	const requestUser = decoded.slice(0, separator)
	const requestPassword = decoded.slice(separator + 1)

	if (!verifyAdminCredentials(requestUser, requestPassword))
		rejectUnauthorized()
}
