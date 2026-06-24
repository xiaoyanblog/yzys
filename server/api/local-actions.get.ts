import { assertAdminEditor } from '../utils/admin-auth'

interface LocalTask {
	id: string
	action: 'build' | 'publish' | 'sync'
	status: 'running' | 'success' | 'error'
	stage: string
	log: string
	startedAt: number
	endedAt?: number
	error?: string
}

const taskKey = '__gss_local_action_task__'
const globalState = globalThis as typeof globalThis & Record<string, LocalTask | undefined>

export default defineEventHandler((event) => {
	assertAdminEditor(event)

	return {
		ok: true,
		task: globalState[taskKey] || null,
	}
})
