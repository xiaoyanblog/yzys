import { readdir, readFile } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import { cwd } from 'node:process'
import { assertAdminEditor } from '../utils/admin-auth'

interface LocalPost {
	file: string
	title: string
	description: string
	date: string
	updated: string
	categories: string[]
	tags: string[]
	draft: boolean
	body: string
}

const postsRoot = join(cwd(), 'content', 'posts')

async function listMarkdownFiles(dir: string): Promise<string[]> {
	const entries = await readdir(dir, { withFileTypes: true })
	const nested = await Promise.all(entries.map(async (entry) => {
		const absolute = join(dir, entry.name)

		if (entry.isDirectory())
			return listMarkdownFiles(absolute)

		return entry.isFile() && entry.name.endsWith('.md') ? [absolute] : []
	}))

	return nested.flat()
}

function parseListValue(value: string) {
	const trimmed = value.trim()
	if (!trimmed)
		return []

	if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
		return trimmed
			.slice(1, -1)
			.split(',')
			.map(item => item.trim().replace(/^['"]|['"]$/g, ''))
			.filter(Boolean)
	}

	return [trimmed.replace(/^['"]|['"]$/g, '')]
}

function parseFrontmatter(source: string) {
	const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/)
	if (!match)
		return { meta: {} as Record<string, string | string[]>, body: source }

	const meta: Record<string, string | string[]> = {}
	const lines = match[1].split(/\r?\n/)

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i]
		const separator = line.indexOf(':')
		if (separator < 1)
			continue

		const key = line.slice(0, separator).trim()
		const rawValue = line.slice(separator + 1).trimStart()
		if (rawValue === '') {
			const values: string[] = []
			while (lines[i + 1]?.startsWith('  - ')) {
				i++
				values.push(lines[i].slice(4).trim().replace(/^['"]|['"]$/g, ''))
			}
			meta[key] = values
			continue
		}

		meta[key] = rawValue.trim().replace(/^['"]|['"]$/g, '')
	}

	return { meta, body: match[2] }
}

export default defineEventHandler(async (event) => {
	assertAdminEditor(event)

	const files = await listMarkdownFiles(postsRoot)
	const posts = await Promise.all(files.map(async (absolute): Promise<LocalPost> => {
		const source = await readFile(absolute, 'utf8')
		const { meta, body } = parseFrontmatter(source)
		const categories = Array.isArray(meta.categories)
			? meta.categories
			: parseListValue(String(meta.categories || meta.category || ''))

		return {
			file: relative(postsRoot, absolute).split(sep).join('/'),
			title: String(meta.title || ''),
			description: String(meta.description || ''),
			date: String(meta.date || ''),
			updated: String(meta.updated || ''),
			categories,
			tags: Array.isArray(meta.tags) ? meta.tags : parseListValue(String(meta.tags || '')),
			draft: String(meta.draft || 'false') === 'true',
			body,
		}
	}))

	return {
		posts: posts.sort((a, b) => (b.date || b.file).localeCompare(a.date || a.file)),
	}
})
