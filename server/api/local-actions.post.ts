import type { H3Event } from 'h3'
import { execFile } from 'node:child_process'
import { access } from 'node:fs/promises'
import { join } from 'node:path'
import { cwd, env, execPath } from 'node:process'
import { promisify } from 'node:util'

interface LocalActionBody {
	action?: 'build' | 'push'
	message?: string
}

const execFileAsync = promisify(execFile)
const root = cwd()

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

async function run(command: string, args: string[]) {
	const { stdout, stderr } = await execFileAsync(command, args, {
		cwd: root,
		env: {
			...env,
			NO_COLOR: '1',
		},
		maxBuffer: 1024 * 1024 * 16,
		windowsHide: true,
	})

	return [stdout, stderr].filter(Boolean).join('\n').trim()
}

async function buildSite() {
	const nuxtCli = join(root, 'node_modules', 'nuxt', 'bin', 'nuxt.mjs')
	await access(nuxtCli)
	return run(execPath, [nuxtCli, 'generate'])
}

async function pushSite(message?: string) {
	await run('git', ['add', '-A'])
	const status = await run('git', ['status', '--porcelain'])
	const output: string[] = []

	if (status) {
		const commitMessage = message?.trim() || `update site ${new Date().toISOString().slice(0, 10)}`
		output.push(await run('git', ['commit', '-m', commitMessage]))
	}
	else {
		output.push('No local changes to commit.')
	}

	output.push(await run('git', ['push']))
	return output.filter(Boolean).join('\n\n')
}

export default defineEventHandler(async (event) => {
	assertLocalEditor(event)

	const body = await readBody<LocalActionBody>(event)
	if (body.action === 'build') {
		return {
			ok: true,
			message: '构建完成。',
			output: await buildSite(),
		}
	}

	if (body.action === 'push') {
		return {
			ok: true,
			message: '提交并推送完成。',
			output: await pushSite(body.message),
		}
	}

	throw createError({
		statusCode: 400,
		statusMessage: 'Unknown local action.',
	})
})
