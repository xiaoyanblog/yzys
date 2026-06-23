<script setup lang="ts">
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

type SectionKey = 'posts' | 'categories' | 'tags'
type EditorMode = 'write' | 'preview' | 'split'

function formatInputDate(date = new Date()) {
	const pad = (value: number) => value.toString().padStart(2, '0')
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function emptyPost() {
	return {
		file: '',
		title: '',
		description: '',
		date: formatInputDate(),
		categoryText: '随笔',
		tagText: '',
		slug: '',
		content: '',
		draft: false,
	}
}

const status = ref('')
const actionStatus = ref('')
const actionBusy = ref<'build' | 'push' | ''>('')
const saving = ref(false)
const section = ref<SectionKey>('posts')
const selectedFile = ref('')
const search = ref('')
const selectedCategory = ref('')
const selectedTag = ref('')
const editorOpen = ref(false)
const editorMode = ref<EditorMode>('write')
const textareaRef = ref<HTMLTextAreaElement>()
const editor = reactive(emptyPost())

const { data, pending, refresh } = await useFetch<{ posts: LocalPost[] }>('/api/local-posts', {
	default: () => ({ posts: [] }),
	server: false,
})

const posts = computed(() => data.value?.posts || [])

const categories = computed(() => {
	const map = new Map<string, number>()
	for (const post of posts.value) {
		for (const category of post.categories.length ? post.categories : ['未分类'])
			map.set(category, (map.get(category) || 0) + 1)
	}
	return [...map.entries()].map(([name, count]) => ({ name, count }))
})

const tags = computed(() => {
	const map = new Map<string, number>()
	for (const post of posts.value) {
		for (const tag of post.tags)
			map.set(tag, (map.get(tag) || 0) + 1)
	}
	return [...map.entries()].map(([name, count]) => ({ name, count }))
})

const filteredPosts = computed(() => {
	const keyword = search.value.trim().toLowerCase()
	return posts.value.filter((post) => {
		const matchesKeyword = !keyword || [
			post.title,
			post.description,
			post.file,
			post.categories.join(' '),
			post.tags.join(' '),
		].some(value => value.toLowerCase().includes(keyword))
		const matchesCategory = !selectedCategory.value || post.categories.includes(selectedCategory.value)
		const matchesTag = !selectedTag.value || post.tags.includes(selectedTag.value)
		return matchesKeyword && matchesCategory && matchesTag
	})
})

const previewHtml = computed(() => renderMarkdown(editor.content))

useSeoMeta({
	title: '文章管理',
	robots: 'noindex,nofollow',
})

function splitText(value: string) {
	return value
		.split(/[,，\s]+/)
		.map(item => item.trim())
		.filter(Boolean)
}

function resetEditor() {
	Object.assign(editor, emptyPost())
	selectedFile.value = ''
	status.value = '正在创建新文章'
	editorOpen.value = true
	editorMode.value = 'write'
	nextTick(() => textareaRef.value?.focus())
}

function editPost(post: LocalPost) {
	selectedFile.value = post.file
	Object.assign(editor, {
		file: post.file,
		title: post.title,
		description: post.description,
		date: post.date || formatInputDate(),
		categoryText: post.categories.join(' '),
		tagText: post.tags.join(' '),
		slug: '',
		content: post.body.trimStart(),
		draft: post.draft,
	})
	status.value = `正在编辑 ${post.file}`
	editorOpen.value = true
}

function showPostsByCategory(name: string) {
	section.value = 'posts'
	selectedCategory.value = name
	selectedTag.value = ''
	editorOpen.value = false
}

function showPostsByTag(name: string) {
	section.value = 'posts'
	selectedTag.value = name
	selectedCategory.value = ''
	editorOpen.value = false
}

function clearFilters() {
	selectedCategory.value = ''
	selectedTag.value = ''
	search.value = ''
}

function insertMarkdown(before: string, after = '', placeholder = '文字') {
	const textarea = textareaRef.value
	if (!textarea)
		return

	const start = textarea.selectionStart
	const end = textarea.selectionEnd
	const selected = editor.content.slice(start, end) || placeholder
	const next = `${editor.content.slice(0, start)}${before}${selected}${after}${editor.content.slice(end)}`
	editor.content = next

	nextTick(() => {
		textarea.focus()
		textarea.selectionStart = start + before.length
		textarea.selectionEnd = start + before.length + selected.length
	})
}

function insertBlock(prefix: string, placeholder = '内容') {
	const textarea = textareaRef.value
	if (!textarea)
		return

	const start = textarea.selectionStart
	const end = textarea.selectionEnd
	const selected = editor.content.slice(start, end) || placeholder
	const needsBreak = start > 0 && editor.content[start - 1] !== '\n'
	const block = `${needsBreak ? '\n' : ''}${prefix}${selected}`
	editor.content = `${editor.content.slice(0, start)}${block}${editor.content.slice(end)}`

	nextTick(() => textarea.focus())
}

function insertLink() {
	insertMarkdown('[', '](https://)', '链接文字')
}

function insertImage() {
	insertBlock('![图片描述](', '/image.jpg)')
}

function escapeHtml(value: string) {
	return value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
}

function renderInline(value: string) {
	return escapeHtml(value)
		.replace(/`([^`]+)`/g, '<code>$1</code>')
		.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
		.replace(/\*([^*]+)\*/g, '<em>$1</em>')
		.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>')
}

function renderMarkdown(markdown: string) {
	const lines = markdown.split(/\r?\n/)
	const html: string[] = []
	let inList = false

	for (const line of lines) {
		if (/^###\s+/.test(line)) {
			if (inList) {
				html.push('</ul>')
				inList = false
			}
			html.push(`<h3>${renderInline(line.replace(/^###\s+/, ''))}</h3>`)
			continue
		}

		if (/^##\s+/.test(line)) {
			if (inList) {
				html.push('</ul>')
				inList = false
			}
			html.push(`<h2>${renderInline(line.replace(/^##\s+/, ''))}</h2>`)
			continue
		}

		if (/^#\s+/.test(line)) {
			if (inList) {
				html.push('</ul>')
				inList = false
			}
			html.push(`<h1>${renderInline(line.replace(/^#\s+/, ''))}</h1>`)
			continue
		}

		if (/^-\s+/.test(line)) {
			if (!inList) {
				html.push('<ul>')
				inList = true
			}
			html.push(`<li>${renderInline(line.replace(/^-\s+/, ''))}</li>`)
			continue
		}

		if (inList) {
			html.push('</ul>')
			inList = false
		}

		if (line.trim())
			html.push(`<p>${renderInline(line)}</p>`)
	}

	if (inList)
		html.push('</ul>')

	return html.join('')
}

async function savePost() {
	saving.value = true
	status.value = '正在保存...'

	try {
		const result = await $fetch<{ file: string }>('/api/local-posts', {
			method: 'POST',
			body: {
				file: editor.file || undefined,
				title: editor.title,
				description: editor.description,
				date: editor.date,
				categories: splitText(editor.categoryText),
				tags: splitText(editor.tagText),
				draft: editor.draft,
				slug: editor.slug,
				content: editor.content,
			},
		})

		await refresh()
		editor.file = result.file
		selectedFile.value = result.file
		status.value = `已保存到 content/posts/${result.file}`
	}
	catch (error) {
		status.value = error instanceof Error ? error.message : '保存失败'
	}
	finally {
		saving.value = false
	}
}

async function runLocalAction(action: 'build' | 'push') {
	actionBusy.value = action
	actionStatus.value = action === 'build' ? '正在构建站点...' : '正在提交并推送...'

	try {
		const result = await $fetch<{ message: string, output: string }>('/api/local-actions', {
			method: 'POST',
			body: {
				action,
				message: editor.title ? `publish ${editor.title}` : undefined,
			},
		})

		actionStatus.value = result.output ? `${result.message}\n${result.output}` : result.message
	}
	catch (error) {
		actionStatus.value = error instanceof Error ? error.message : '操作失败'
	}
	finally {
		actionBusy.value = ''
	}
}
</script>

<template>
<div class="desk">
	<aside class="sidebar">
		<div class="window-dots">
			<span />
			<span />
			<span />
		</div>

		<div class="brand">
			<div class="brand-mark">
				文
			</div>
			<strong>本地写作</strong>
		</div>

		<nav>
			<button :class="{ active: section === 'posts' }" type="button" @click="section = 'posts'; editorOpen = false">
				<Icon name="tabler:file-text" />
				<span>文章</span>
				<b>{{ posts.length }}</b>
			</button>
			<button :class="{ active: section === 'categories' }" type="button" @click="section = 'categories'; editorOpen = false">
				<Icon name="tabler:folder" />
				<span>分类</span>
				<b>{{ categories.length }}</b>
			</button>
			<button :class="{ active: section === 'tags' }" type="button" @click="section = 'tags'; editorOpen = false">
				<Icon name="tabler:tags" />
				<span>标签</span>
				<b>{{ tags.length }}</b>
			</button>
		</nav>

		<div class="sidebar-actions">
			<a class="ghost-action" href="/" target="_blank">
				<Icon name="tabler:eye" />
				预览
			</a>
			<button class="sync-action" type="button" :disabled="Boolean(actionBusy)" @click="runLocalAction('push')">
				<Icon :name="actionBusy === 'push' ? 'tabler:loader-2' : 'tabler:rocket'" />
				{{ actionBusy === 'push' ? '同步中' : '同步' }}
			</button>
			<button class="ghost-action" type="button" :disabled="Boolean(actionBusy)" @click="runLocalAction('build')">
				<Icon :name="actionBusy === 'build' ? 'tabler:loader-2' : 'tabler:hammer'" />
				{{ actionBusy === 'build' ? '构建中' : '构建站点' }}
			</button>
		</div>
	</aside>

	<main class="main">
		<header class="topbar">
			<div class="search-box">
				<Icon name="tabler:search" />
				<input v-model="search" placeholder="搜索文章、分类、标签">
			</div>
			<button class="new-button" type="button" @click="resetEditor">
				<Icon name="tabler:plus" />
				新建
			</button>
		</header>

		<section v-if="!editorOpen" class="content-board">
			<div v-if="section === 'posts'" class="post-list-view">
				<div class="board-head">
					<div>
						<h1>文章</h1>
						<p>{{ filteredPosts.length }} 篇文章</p>
					</div>
					<button v-if="selectedCategory || selectedTag || search" type="button" @click="clearFilters">
						清除筛选
					</button>
				</div>

				<p v-if="pending" class="empty">
					正在读取文章...
				</p>

				<button
					v-for="post in filteredPosts"
					:key="post.file"
					class="article-card"
					type="button"
					@click="editPost(post)"
				>
					<span class="select-box" />
					<div>
						<h2>{{ post.title || '未命名文章' }}</h2>
						<div class="meta-row">
							<span :class="post.draft ? 'draft-dot' : 'published-dot'" />
							{{ post.draft ? '草稿' : '已发布' }}
							<i />
							<Icon name="tabler:calendar" />
							{{ post.date || '未设置日期' }}
							<i />
							<Icon name="tabler:folder" />
							{{ post.categories[0] || '未分类' }}
						</div>
						<div v-if="post.tags.length" class="tag-row">
							<span v-for="tag in post.tags" :key="tag">{{ tag }}</span>
						</div>
					</div>
				</button>
			</div>

			<div v-else-if="section === 'categories'" class="taxonomy-view">
				<div class="board-head">
					<div>
						<h1>分类</h1>
						<p>点击分类查看对应文章</p>
					</div>
				</div>
				<button v-for="item in categories" :key="item.name" class="taxonomy-card" type="button" @click="showPostsByCategory(item.name)">
					<Icon name="tabler:folder" />
					<strong>{{ item.name }}</strong>
					<span>{{ item.count }} 篇</span>
				</button>
			</div>

			<div v-else class="taxonomy-view">
				<div class="board-head">
					<div>
						<h1>标签</h1>
						<p>点击标签查看对应文章</p>
					</div>
				</div>
				<button v-for="item in tags" :key="item.name" class="taxonomy-card" type="button" @click="showPostsByTag(item.name)">
					<Icon name="tabler:tag" />
					<strong>{{ item.name }}</strong>
					<span>{{ item.count }} 篇</span>
				</button>
			</div>
		</section>

		<section v-else class="editor-shell">
			<header class="editor-head">
				<button class="back-button" type="button" @click="editorOpen = false">
					<Icon name="tabler:arrow-left" />
				</button>
				<input v-model="editor.title" class="title-input" required placeholder="文章标题">
				<div class="mode-tabs">
					<button :class="{ active: editorMode === 'write' }" type="button" @click="editorMode = 'write'">
						写作
					</button>
					<button :class="{ active: editorMode === 'split' }" type="button" @click="editorMode = 'split'">
						分屏
					</button>
					<button :class="{ active: editorMode === 'preview' }" type="button" @click="editorMode = 'preview'">
						预览
					</button>
				</div>
			</header>

			<div class="meta-panel">
				<label>
					<span>摘要</span>
					<input v-model="editor.description" placeholder="一句话摘要，可留空">
				</label>
				<label>
					<span>日期</span>
					<input v-model="editor.date">
				</label>
				<label>
					<span>分类</span>
					<input v-model="editor.categoryText" placeholder="随笔">
				</label>
				<label>
					<span>标签</span>
					<input v-model="editor.tagText" placeholder="用空格或逗号分隔">
				</label>
				<label>
					<span>文件名</span>
					<input v-model="editor.slug" :disabled="Boolean(editor.file)" placeholder="留空自动生成">
				</label>
				<label class="draft-toggle">
					<input v-model="editor.draft" type="checkbox">
					<span>保存为草稿</span>
				</label>
			</div>

			<div class="markdown-toolbar">
				<button type="button" title="标题" @click="insertBlock('## ', '标题')">
					<Icon name="tabler:heading" />
				</button>
				<button type="button" title="粗体" @click="insertMarkdown('**', '**')">
					<Icon name="tabler:bold" />
				</button>
				<button type="button" title="斜体" @click="insertMarkdown('*', '*')">
					<Icon name="tabler:italic" />
				</button>
				<button type="button" title="引用" @click="insertBlock('> ', '引用')">
					<Icon name="tabler:blockquote" />
				</button>
				<button type="button" title="列表" @click="insertBlock('- ', '列表项')">
					<Icon name="tabler:list" />
				</button>
				<button type="button" title="代码" @click="insertMarkdown('`', '`', 'code')">
					<Icon name="tabler:code" />
				</button>
				<button type="button" title="链接" @click="insertLink">
					<Icon name="tabler:link" />
				</button>
				<button type="button" title="图片" @click="insertImage">
					<Icon name="tabler:photo" />
				</button>
			</div>

			<div class="writer-grid" :class="`mode-${editorMode}`">
				<textarea
					v-show="editorMode !== 'preview'"
					ref="textareaRef"
					v-model="editor.content"
					placeholder="像发 QQ 空间一样，把想写的话写在这里。可以用上方按钮插入 Markdown。"
				/>
				<article v-show="editorMode !== 'write'" class="markdown-preview" v-html="previewHtml" />
			</div>

			<footer class="editor-actions">
				<div class="status-stack">
					<p>{{ status || '写完后先保存，再构建或同步。' }}</p>
					<pre v-if="actionStatus">{{ actionStatus }}</pre>
				</div>
				<button class="save-button" type="button" :disabled="saving" @click="savePost">
					<Icon :name="saving ? 'tabler:loader-2' : 'tabler:device-floppy'" />
					{{ saving ? '保存中' : '保存文章' }}
				</button>
			</footer>
		</section>
	</main>
</div>
</template>

<style scoped lang="scss">
.desk {
	display: grid;
	grid-template-columns: 17rem minmax(0, 1fr);
	width: 100vw;
	min-height: 100vh;
	background: #f5efe4;
	color: #413d38;
}

button,
input,
textarea {
	font: inherit;
}

.sidebar {
	display: flex;
	flex-direction: column;
	min-height: 100vh;
	padding: 1rem 0.9rem;
	background: #ebe5d7;
}

.window-dots {
	display: flex;
	gap: 0.55rem;
	margin: 0.2rem 0 2rem;

	span {
		width: 0.8rem;
		height: 0.8rem;
		border-radius: 50%;
		background: #ff5c55;

		&:nth-child(2) {
			background: #ffc142;
		}

		&:nth-child(3) {
			background: #28c840;
		}
	}
}

.brand {
	display: grid;
	place-items: center;
	gap: 0.7rem;
	margin-bottom: 2.2rem;
	color: #2e2a26;
}

.brand-mark {
	display: grid;
	place-items: center;
	width: 4rem;
	height: 4rem;
	border: 0.25rem solid #161411;
	border-radius: 50%;
	background: #ffd62e;
	font-size: 1.5rem;
	font-weight: 900;
}

nav {
	display: grid;
	gap: 0.5rem;

	button {
		display: grid;
		grid-template-columns: 1.3rem 1fr auto;
		align-items: center;
		gap: 0.8rem;
		width: 100%;
		padding: 0.95rem 1rem;
		border-radius: 8px;
		text-align: left;
		color: #6d675f;

		&.active,
		&:hover {
			background: #ead9c5;
			color: #dc7944;
		}

		b {
			font-weight: 500;
			color: #a69d92;
		}
	}
}

.sidebar-actions {
	display: grid;
	gap: 0.7rem;
	margin-top: auto;
}

.ghost-action,
.sync-action {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 0.45rem;
	height: 2.8rem;
	border-radius: 999px;
}

.ghost-action {
	border: 1px solid #e2cdb8;
	background: #fffbf4;
}

.sync-action {
	background: #dd7c45;
	font-weight: 800;
	color: white;
}

.main {
	display: flex;
	flex-direction: column;
	min-width: 0;
}

.topbar {
	display: flex;
	align-items: center;
	justify-content: flex-end;
	gap: 0.8rem;
	height: 4.4rem;
	padding: 0 1.8rem;
	border-bottom: 1px solid #e3d9c9;
	background: #f7f2e8;
}

.search-box {
	display: flex;
	align-items: center;
	gap: 0.55rem;
	width: min(24rem, 52vw);
	height: 2.6rem;
	padding: 0 0.8rem;
	border: 1px solid #e3d2c0;
	border-radius: 999px;
	background: #fffaf1;
	color: #8a8177;

	input {
		width: 100%;
	}
}

.new-button,
.save-button {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: 0.45rem;
	height: 2.6rem;
	padding: 0 1rem;
	border-radius: 999px;
	background: #dd7c45;
	font-weight: 800;
	color: white;
}

.content-board,
.editor-shell {
	flex: 1;
	min-height: 0;
	padding: 1.4rem;
}

.board-head {
	display: flex;
	align-items: center;
	justify-content: space-between;
	margin-bottom: 1rem;

	h1 {
		font-size: 1.55rem;
	}

	p {
		margin-top: 0.25rem;
		color: #8a8177;
	}

	button {
		border-radius: 999px;
		padding: 0.55rem 0.9rem;
		background: #fff7ed;
		color: #dd7c45;
	}
}

.post-list-view {
	display: grid;
	gap: 0.9rem;
}

.article-card {
	display: grid;
	grid-template-columns: 1.4rem minmax(0, 1fr);
	gap: 1.1rem;
	width: 100%;
	padding: 1.25rem 1.35rem;
	border: 1px solid #ead8c6;
	border-radius: 8px;
	background: #fff9ef;
	text-align: left;

	&:hover {
		border-color: #e5ad86;
		background: #fff6ea;
	}

	h2 {
		margin-bottom: 0.65rem;
		font-size: 1.05rem;
		color: #3e3934;
	}
}

.select-box {
	width: 1.1rem;
	height: 1.1rem;
	margin-top: 0.15rem;
	border: 1px solid #eb8a52;
	border-radius: 5px;
}

.meta-row {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: 0.45rem;
	color: #7d746b;

	i {
		width: 1px;
		height: 0.9rem;
		background: #e7c7ad;
	}
}

.published-dot,
.draft-dot {
	width: 0.45rem;
	height: 0.45rem;
	border-radius: 50%;
	background: #18bf5b;
}

.draft-dot {
	background: #f0a33a;
}

.tag-row {
	display: flex;
	flex-wrap: wrap;
	gap: 0.45rem;
	margin-top: 0.65rem;

	span {
		padding: 0.18rem 0.65rem;
		border: 1px solid #f0c5a6;
		border-radius: 999px;
		background: #fff1e5;
		color: #dd7c45;
	}
}

.taxonomy-view {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
	gap: 0.9rem;
	align-content: start;
}

.taxonomy-card {
	display: grid;
	grid-template-columns: 1.4rem 1fr auto;
	align-items: center;
	gap: 0.75rem;
	padding: 1rem;
	border: 1px solid #ead8c6;
	border-radius: 8px;
	background: #fff9ef;
	text-align: left;

	span {
		color: #9b9288;
	}
}

.empty {
	color: #8a8177;
}

.editor-shell {
	display: flex;
	flex-direction: column;
	gap: 0.85rem;
}

.editor-head {
	display: grid;
	grid-template-columns: auto minmax(0, 1fr) auto;
	align-items: center;
	gap: 0.85rem;
}

.back-button,
.markdown-toolbar button {
	display: grid;
	place-items: center;
	width: 2.45rem;
	height: 2.45rem;
	border-radius: 8px;
	background: #eee3d3;
	color: #5d554c;
}

.title-input {
	height: 3.1rem;
	padding: 0 1rem;
	border-radius: 8px;
	background: #fffaf2;
	font-size: 1.4rem;
	font-weight: 800;
	color: #332f2a;
}

.mode-tabs {
	display: flex;
	padding: 0.2rem;
	border-radius: 999px;
	background: #eee3d3;

	button {
		height: 2.1rem;
		padding: 0 0.85rem;
		border-radius: 999px;
		color: #7d746b;

		&.active {
			background: #fffaf2;
			color: #dd7c45;
		}
	}
}

.meta-panel {
	display: grid;
	grid-template-columns: 1.4fr 0.8fr 0.8fr 1fr 1fr auto;
	gap: 0.7rem;
	padding: 0.8rem;
	border: 1px solid #ead8c6;
	border-radius: 8px;
	background: #fff9ef;
}

label {
	display: grid;
	gap: 0.3rem;
	min-width: 0;
	color: #80776e;

	span {
		font-size: 0.8rem;
	}

	input {
		height: 2.35rem;
		padding: 0 0.65rem;
		border: 1px solid #e5d3bf;
		border-radius: 8px;
		background: #fffdf8;
		color: #332f2a;
	}
}

.draft-toggle {
	align-content: end;
	grid-template-columns: auto 1fr;
	align-items: center;
	gap: 0.45rem;

	input {
		width: 1rem;
		height: 1rem;
	}
}

.markdown-toolbar {
	display: flex;
	gap: 0.35rem;
	padding: 0.35rem;
	border: 1px solid #ead8c6;
	border-radius: 8px;
	background: #fff9ef;
}

.writer-grid {
	display: grid;
	flex: 1;
	min-height: 28rem;
	border: 1px solid #ead8c6;
	border-radius: 8px;
	background: #fffaf2;
	overflow: hidden;

	&.mode-split {
		grid-template-columns: 1fr 1fr;
	}

	&.mode-write,
	&.mode-preview {
		grid-template-columns: 1fr;
	}

	textarea,
	.markdown-preview {
		width: 100%;
		min-height: 100%;
		padding: 1.2rem;
		background: #fffaf2;
		color: #312d29;
		line-height: 1.75;
	}

	textarea {
		resize: none;
		outline: none;
		font-family: var(--font-basic), sans-serif;
	}
}

.markdown-preview {
	overflow: auto;
	border-left: 1px solid #ead8c6;

	:deep(h1),
	:deep(h2),
	:deep(h3) {
		margin: 1em 0 0.45em;
		color: #28231f;
	}

	:deep(p),
	:deep(li) {
		margin: 0.5em 0;
	}

	:deep(code) {
		padding: 0.1em 0.35em;
		border-radius: 5px;
		background: #efe1cf;
	}

	:deep(a) {
		color: #d06f3b;
	}
}

.editor-actions {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 1rem;
}

.status-stack {
	display: grid;
	gap: 0.35rem;
	min-width: 0;
	color: #7d746b;

	pre {
		overflow: auto;
		max-height: 6rem;
		padding: 0.55rem;
		border: 1px solid #ead8c6;
		border-radius: 8px;
		background: #fff9ef;
		font-size: 0.78rem;
		white-space: pre-wrap;
	}
}

@media (max-width: 900px) {
	.desk {
		grid-template-columns: 1fr;
	}

	.sidebar {
		min-height: auto;
	}

	.meta-panel,
	.editor-head,
	.writer-grid.mode-split {
		grid-template-columns: 1fr;
	}

	.markdown-preview {
		border-left: 0;
		border-top: 1px solid #ead8c6;
	}
}
</style>
