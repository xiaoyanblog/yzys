import type { H3Event } from 'h3'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, normalize, sep } from 'node:path'
import { cwd, env } from 'node:process'

interface SavePostBody {
	file?: string
	title?: string
	description?: string
	date?: string
	categories?: string[]
	tags?: string[]
	draft?: boolean
	slug?: string
	content?: string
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

function pad(value: number) {
	return value.toString().padStart(2, '0')
}

function formatDate(date = new Date()) {
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function slugify(value: string) {
	const slug = value
		.trim()
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[\u0300-\u036F]/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')

	return slug || `post-${Date.now()}`
}

function escapeYaml(value: string) {
	return JSON.stringify(value || '')
}

function yamlList(key: string, values: string[]) {
	const clean = values.map(item => item.trim()).filter(Boolean)
	if (!clean.length)
		return ''

	return `${key}:\n${clean.map(item => `  - ${escapeYaml(item)}`).join('\n')}\n`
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

function createFilePath(dateText: string, title: string, slug?: string) {
	const year = /^\d{4}/.test(dateText) ? dateText.slice(0, 4) : new Date().getFullYear().toString()
	return `${year}/${slugify(slug || title)}.md`
}

export default defineEventHandler(async (event) => {
	assertLocalEditor(event)

	const body = await readBody<SavePostBody>(event)
	const title = body.title?.trim()
	const content = body.content?.trimEnd() || ''
	const date = body.date?.trim() || formatDate()
	const categories = body.categories?.map(item => item.trim()).filter(Boolean) || ['随笔']
	const tags = body.tags?.map(item => item.trim()).filter(Boolean) || []

	if (!title) {
		throw createError({
			statusCode: 400,
			statusMessage: 'Title is required.',
		})
	}

	const relativeFile = normalizeRelativeFile(body.file || createFilePath(date, title, body.slug))
	const absoluteFile = join(postsRoot, ...relativeFile.split('/'))
	const normalizedRoot = `${normalize(postsRoot)}${sep}`
	const normalizedFile = normalize(absoluteFile)

	if (!normalizedFile.startsWith(normalizedRoot)) {
		throw createError({
			statusCode: 400,
			statusMessage: 'Invalid article file path.',
		})
	}

	const frontmatter = [
		'---',
		`title: ${escapeYaml(title)}`,
		`date: ${date}`,
		body.description?.trim() ? `description: ${escapeYaml(body.description.trim())}` : '',
		yamlList('categories', categories).trimEnd(),
		yamlList('tags', tags).trimEnd(),
		body.draft ? 'draft: true' : '',
		'---',
	].filter(line => line !== '').join('\n')

	const markdown = [
		frontmatter,
		'',
		content || '写点什么吧。',
		'',
	].join('\n')

	await mkdir(dirname(absoluteFile), { recursive: true })
	await writeFile(absoluteFile, markdown, 'utf8')

	return {
		ok: true,
		file: relativeFile,
	}
})
