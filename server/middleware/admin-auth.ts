import { assertAdminEditor, isAdminAuthenticated } from '../utils/admin-auth'

export default defineEventHandler((event) => {
	const path = getRequestURL(event).pathname

	if (path.startsWith('/api/local-')) {
		assertAdminEditor(event)
		return
	}

	if (path === '/manage' && !isAdminAuthenticated(event)) {
		return sendRedirect(event, `/login?next=${encodeURIComponent(path)}`, 302)
	}
})
