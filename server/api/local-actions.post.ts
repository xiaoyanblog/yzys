import type { H3Event } from 'h3'
import type { Buffer } from 'node:buffer'
import { spawn } from 'node:child_process'
import { access } from 'node:fs/promises'
import { join } from 'node:path'
import { cwd, env, execPath } from 'node:process'

interface LocalActionBody {
	action?: 'build' | 'publish'
	message?: string
}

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

interface CommandResult {
	output: string
	stdout: string
}

const root = cwd()
const buildTimeoutMs = 1000 * 60 * 5
const gitTimeoutMs = 1000 * 60 * 2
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

function appendLog(task: LocalTask, text: string) {
	if (!text)
		return

	task.log += text.endsWith('\n') ? text : `${text}\n`
}

function setStage(task: LocalTask, stage: string) {
	task.stage = stage
	appendLog(task, `\n${stage}`)
}

function run(command: string, args: string[], task: LocalTask, timeout: number): Promise<CommandResult> {
	return new Promise((resolve, reject) => {
		const child = spawn(command, args, {
			cwd: root,
			env: {
				...env,
				GIT_TERMINAL_PROMPT: '0',
				NO_COLOR: '1',
			},
			windowsHide: true,
		})

		let stdout = ''
		let output = ''
		let settled = false
		const timer = setTimeout(() => {
			if (settled)
				return

			settled = true
			child.kill()
			reject(new Error(`Command timed out after ${Math.round(timeout / 1000)}s: ${command} ${args.join(' ')}`))
		}, timeout)

		child.stdout.on('data', (chunk: Buffer) => {
			const text = chunk.toString()
			stdout += text
			output += text
			appendLog(task, text)
		})

		child.stderr.on('data', (chunk: Buffer) => {
			const text = chunk.toString()
			output += text
			appendLog(task, text)
		})

		child.on('error', (error) => {
			if (settled)
				return

			settled = true
			clearTimeout(timer)
			reject(error)
		})

		child.on('close', (code) => {
			if (settled)
				return

			settled = true
			clearTimeout(timer)
			if (code === 0)
				resolve({ output: output.trim(), stdout: stdout.trim() })
			else
				reject(new Error(`Command failed with exit code ${code}: ${command} ${args.join(' ')}`))
		})
	})
}

async function buildSite(task: LocalTask) {
	const nuxtCli = join(root, 'node_modules', 'nuxt', 'bin', 'nuxt.mjs')
	await access(nuxtCli)
	setStage(task, '正在构建站点...')
	await run(execPath, [nuxtCli, 'generate'], task, buildTimeoutMs)
	appendLog(task, '\n构建完成。')
}

async function pushSite(task: LocalTask, message?: string) {
	setStage(task, '正在暂存本地改动...')
	await run('git', ['add', '-A'], task, gitTimeoutMs)

	setStage(task, '正在检查 Git 状态...')
	const status = await run('git', ['status', '--porcelain'], task, gitTimeoutMs)

	if (status.stdout.trim()) {
		const commitMessage = message?.trim() || `update site ${new Date().toISOString().slice(0, 10)}`
		setStage(task, `正在提交：${commitMessage}`)
		await run('git', ['commit', '-m', commitMessage], task, gitTimeoutMs)
	}
	else {
		appendLog(task, '没有需要提交的本地改动。')
	}

	setStage(task, '正在推送到远程仓库...')
	await run('git', ['push'], task, gitTimeoutMs)
	appendLog(task, '\n推送完成。')
}

function startTask(action: 'build' | 'publish', message?: string) {
	const running = globalState[taskKey]
	if (running?.status === 'running')
		return running

	const task: LocalTask = {
		id: `${Date.now()}`,
		action,
		status: 'running',
		stage: '准备开始...',
		log: '任务已启动。\n',
		startedAt: Date.now(),
	}

	globalState[taskKey] = task

	void (async () => {
		try {
			await buildSite(task)
			if (action === 'publish')
				await pushSite(task, message)

			task.status = 'success'
			task.stage = action === 'publish' ? '发布完成' : '构建完成'
			task.endedAt = Date.now()
		}
		catch (error) {
			const message = error instanceof Error ? error.message : 'Local action failed.'
			task.status = 'error'
			task.stage = '任务失败'
			task.error = message
			task.endedAt = Date.now()
			appendLog(task, `\n${message}`)
		}
	})()

	return task
}

export default defineEventHandler(async (event) => {
	assertLocalEditor(event)

	const body = await readBody<LocalActionBody>(event)
	if (body.action === 'build' || body.action === 'publish') {
		return {
			ok: true,
			task: startTask(body.action, body.message),
		}
	}

	throw createError({
		statusCode: 400,
		statusMessage: 'Unknown local action.',
	})
})
