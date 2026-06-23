import type { H3Event } from 'h3'
import { unlink } from 'node:fs/promises'
import { join, normalize, sep } from 'node:path'
import { cwd, env } from 'node:process'

interface DeletePostBody {
	file?: string
}

const postsRoot = join(cwd(), 'content', 'posts')

function assertLocalEditor(event: H3Event) {
	if (env.NODE_ENV === 'production') {
		throw createError({
			statusCode: 403,
			statusMessage: 'Local article manager is disabled in production.',
		})
	}

	const host = getRequestHost(event).split(':')[0]
	if (!['localhost', '127.0.0.1', '[::1]', '::1'].includes(host)) {
		throw createError({
			statusCode: 403,
			statusMessage: 'Local article manager only accepts localhost requests.',
		})
	}
}

function normalizeRelativeFile(file: string) {
	const normalized = normalize(file).replaceAll('\\', '/')
	if (!normalized.endsWith('.md') || normalized.startsWith('../') || normalized.includes('/../') || normalized.startsWith('/')) {
		throw createError({
			statusCode: 400,
			statusMessage: 'Invalid article file path.',
		})
	}

	return normalized
}

export default defineEventHandler(async (event) => {
	assertLocalEditor(event)

	const body = await readBody<DeletePostBody>(event)
	if (!body.file) {
		throw createError({
			statusCode: 400,
			statusMessage: 'Article file is required.',
		})
	}

	const relativeFile = normalizeRelativeFile(body.file)
	const absoluteFile = join(postsRoot, ...relativeFile.split('/'))
	const normalizedRoot = `${normalize(postsRoot)}${sep}`
	const normalizedFile = normalize(absoluteFile)

	if (!normalizedFile.startsWith(normalizedRoot)) {
		throw createError({
			statusCode: 400,
			statusMessage: 'Invalid article file path.',
		})
	}

	await unlink(absoluteFile)

	return {
		ok: true,
		file: relativeFile,
	}
})
