import { unlink } from 'node:fs/promises'
import { join, normalize, sep } from 'node:path'
import { cwd } from 'node:process'
import { assertAdminEditor } from '../utils/admin-auth'

interface DeletePostBody {
	file?: string
}

const postsRoot = join(cwd(), 'content', 'posts')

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
	assertAdminEditor(event)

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
