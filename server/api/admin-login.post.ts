import { createAdminSession, verifyAdminCredentials } from '../utils/admin-auth'

interface LoginBody {
	username?: string
	password?: string
}

export default defineEventHandler(async (event) => {
	const body = await readBody<LoginBody>(event)
	const username = body.username?.trim() || ''
	const password = body.password || ''

	if (!verifyAdminCredentials(username, password)) {
		throw createError({
			statusCode: 401,
			statusMessage: '用户名或密码不正确。',
		})
	}

	createAdminSession(event, username)

	return { ok: true }
})
