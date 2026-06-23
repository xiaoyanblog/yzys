import type { H3Event } from 'h3'
import { env } from 'node:process'

interface LocalTask {
	id: string
	action: 'build' | 'publish'
	status: 'running' | 'success' | 'error'
	stage: string
	log: string
	startedAt: number
	endedAt?: number
	error?: string
}

const taskKey = '__gss_local_action_task__'
const globalState = globalThis as typeof globalThis & Record<string, LocalTask | undefined>

function assertLocalEditor(event: H3Event) {
	if (env.NODE_ENV === 'production') {
		throw createError({
			statusCode: 403,
			statusMessage: 'Local actions are disabled in production.',
		})
	}

	const host = getRequestHost(event).split(':')[0]
	if (!['localhost', '127.0.0.1', '[::1]', '::1'].includes(host)) {
		throw createError({
			statusCode: 403,
			statusMessage: 'Local actions only accept localhost requests.',
		})
	}
}

export default defineEventHandler((event) => {
	assertLocalEditor(event)

	return {
		ok: true,
		task: globalState[taskKey] || null,
	}
})
