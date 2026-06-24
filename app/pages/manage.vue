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

type SectionKey = 'posts' | 'drafts' | 'categories' | 'tags' | 'deploy'
type ToastType = 'success' | 'error'

interface EditorState {
	file: string
	title: string
	description: string
	date: string
	categoryText: string
	tagText: string
	slug: string
	content: string
	draft: boolean
}

interface LocalActionTask {
	id: string
	action: 'build' | 'publish' | 'sync'
	status: 'running' | 'success' | 'error'
	stage: string
	log: string
	startedAt: number
	endedAt?: number
	error?: string
}

function pad(value: number) {
	return value.toString().padStart(2, '0')
}

function formatDate(date = new Date()) {
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function emptyPost(): EditorState {
	return {
		file: '',
		title: '',
		description: '',
		date: formatDate(),
		categoryText: '随笔',
		tagText: '',
		slug: '',
		content: '',
		draft: false,
	}
}

const section = ref<SectionKey>('posts')
const search = ref('')
const editorOpen = ref(false)
const saving = ref(false)
const refreshing = ref(false)
const actionBusy = ref<'build' | 'publish' | 'sync' | ''>('')
const actionStep = ref('')
const actionElapsed = ref(0)
const actionLog = ref('')
const activeTaskId = ref('')
const toastMessage = ref('')
const toastType = ref<ToastType>('success')
const theme = ref<'light' | 'dark'>('light')
const textareaRef = ref<HTMLTextAreaElement>()
const editor = reactive<EditorState>(emptyPost())
const confirmPost = ref<LocalPost>()
let actionTimer: ReturnType<typeof window.setInterval> | undefined

const { data, pending, refresh } = await useFetch<{ posts: LocalPost[] }>('/api/local-posts', {
	default: () => ({ posts: [] }),
	server: false,
})

const posts = computed(() => data.value?.posts || [])
const publishedPosts = computed(() => posts.value.filter(post => !post.draft))
const draftPosts = computed(() => posts.value.filter(post => post.draft))

const totalWords = computed(() => posts.value.reduce((sum, post) => {
	return sum + stripMarkdown(post.body).length
}, 0))

const categories = computed(() => {
	const map = new Map<string, number>()
	for (const post of posts.value) {
		const names = post.categories.length ? post.categories : ['未分类']
		for (const name of names)
			map.set(name, (map.get(name) || 0) + 1)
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

const visiblePosts = computed(() => {
	const keyword = search.value.trim().toLowerCase()
	const base = section.value === 'drafts' ? draftPosts.value : posts.value
	return base.filter((post) => {
		if (!keyword)
			return true

		return [
			post.title,
			post.description,
			post.file,
			post.categories.join(' '),
			post.tags.join(' '),
		].some(value => value.toLowerCase().includes(keyword))
	})
})

const pageTitle = computed(() => {
	if (section.value === 'drafts')
		return '草稿箱'
	if (section.value === 'categories')
		return '分类'
	if (section.value === 'tags')
		return '标签'
	if (section.value === 'deploy')
		return '发布部署'
	return '所有文章'
})

useSeoMeta({
	title: '文章管理',
	robots: 'noindex,nofollow',
})

onMounted(() => {
	const savedTheme = localStorage.getItem('blog-manager-theme')
	theme.value = savedTheme === 'dark' ? 'dark' : 'light'
	void (async () => {
		const result = await $fetch<{ task: LocalActionTask | null }>('/api/local-actions')
		applyActionTask(result.task)
		if (result.task?.status === 'running')
			actionTimer = window.setInterval(pollActionTask, 1000)
	})()
})

function setSection(next: SectionKey) {
	section.value = next
	editorOpen.value = false
	search.value = ''
}

function showToast(message: string, type: ToastType = 'success') {
	toastMessage.value = message
	toastType.value = type
	window.setTimeout(() => {
		if (toastMessage.value === message)
			toastMessage.value = ''
	}, 3000)
}

async function refreshPosts() {
	refreshing.value = true
	try {
		await refresh()
		showToast('文章列表已刷新')
	}
	catch (error) {
		showToast(error instanceof Error ? error.message : '刷新失败', 'error')
	}
	finally {
		refreshing.value = false
	}
}

function splitText(value: string) {
	return value
		.split(/[,，\s]+/)
		.map(item => item.trim())
		.filter(Boolean)
}

function stripMarkdown(value: string) {
	return value
		.replace(/```[\s\S]*?```/g, '')
		.replace(/!\[[^\]]*\]\([^)]+\)/g, '')
		.replace(/\[[^\]]+\]\([^)]+\)/g, '')
		.replace(/[#>*_`~-]/g, '')
		.replace(/\s+/g, '')
}

function postSummary(post: LocalPost) {
	const source = post.description || stripMarkdown(post.body)
	return source ? source.slice(0, 130) : '还没有摘要。'
}

function openNewPost() {
	Object.assign(editor, emptyPost())
	editorOpen.value = true
	nextTick(() => textareaRef.value?.focus())
}

function openPost(post: LocalPost) {
	Object.assign(editor, {
		file: post.file,
		title: post.title,
		description: post.description,
		date: post.date ? post.date.slice(0, 10) : formatDate(),
		categoryText: post.categories.join(', ') || '随笔',
		tagText: post.tags.join(', '),
		slug: '',
		content: post.body.trimStart(),
		draft: post.draft,
	})
	editorOpen.value = true
	nextTick(() => textareaRef.value?.focus())
}

function insertMarkdown(before: string, after = '', placeholder = '文字') {
	const textarea = textareaRef.value
	if (!textarea)
		return

	const start = textarea.selectionStart
	const end = textarea.selectionEnd
	const selected = editor.content.slice(start, end) || placeholder
	editor.content = `${editor.content.slice(0, start)}${before}${selected}${after}${editor.content.slice(end)}`

	nextTick(() => {
		textarea.focus()
		textarea.selectionStart = start + before.length
		textarea.selectionEnd = start + before.length + selected.length
	})
}

function insertPrefix(prefix: string) {
	const textarea = textareaRef.value
	if (!textarea)
		return

	const start = textarea.selectionStart
	const lineStart = editor.content.lastIndexOf('\n', start - 1) + 1
	editor.content = `${editor.content.slice(0, lineStart)}${prefix}${editor.content.slice(lineStart)}`

	nextTick(() => {
		textarea.focus()
		textarea.selectionStart = start + prefix.length
		textarea.selectionEnd = start + prefix.length
	})
}

function insertLink() {
	insertMarkdown('[', '](url)', '链接文字')
}

function insertImage() {
	insertMarkdown('![', '](image-url)', '图片描述')
}

function insertHr() {
	const textarea = textareaRef.value
	if (!textarea)
		return

	const start = textarea.selectionStart
	const prefix = start > 0 && editor.content[start - 1] !== '\n' ? '\n' : ''
	editor.content = `${editor.content.slice(0, start)}${prefix}---\n${editor.content.slice(start)}`
	nextTick(() => textarea.focus())
}

function smartParagraphs(value: string) {
	const lines = value.split('\n')
	const result: string[] = []
	let inCode = false

	for (const line of lines) {
		const trimmed = line.trim()
		if (trimmed.startsWith('```')) {
			inCode = !inCode
			result.push(line)
			continue
		}

		if (inCode || !trimmed) {
			result.push(line)
			continue
		}

		const isMarker = /^(?:#{1,6}\s|>\s|[-*+]\s|\d+\.\s|---)/.test(trimmed)
		const previous = result.at(-1)?.trim() || ''
		const previousIsMarker = /^(?:#{1,6}\s|>\s|[-*+]\s|\d+\.\s|---|```)/.test(previous)
		if (previous && !previousIsMarker && !isMarker)
			result.push('')

		result.push(line)
	}

	return result.join('\n')
}

async function savePost(isDraft: boolean) {
	if (!editor.title.trim()) {
		showToast('标题不能为空', 'error')
		return
	}

	saving.value = true
	editor.draft = isDraft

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
				draft: isDraft,
				slug: editor.slug,
				content: smartParagraphs(editor.content),
			},
		})

		await refresh()
		editor.file = result.file
		editorOpen.value = false
		section.value = isDraft ? 'drafts' : 'posts'
		showToast(isDraft ? '草稿已保存' : '文章已发布')
	}
	catch (error) {
		showToast(error instanceof Error ? error.message : '保存失败', 'error')
	}
	finally {
		saving.value = false
	}
}

async function deletePost(post: LocalPost) {
	try {
		await $fetch('/api/local-posts', {
			method: 'DELETE',
			body: { file: post.file },
		})
		await refresh()
		confirmPost.value = undefined
		showToast('文章已删除')
	}
	catch (error) {
		showToast(error instanceof Error ? error.message : '删除失败', 'error')
	}
}

function stopActionPolling() {
	if (!actionTimer)
		return

	window.clearInterval(actionTimer)
	actionTimer = undefined
}

function startStartupTimer() {
	stopActionPolling()
	actionTimer = window.setInterval(() => {
		actionElapsed.value += 1
	}, 1000)
}

function startTaskPolling() {
	stopActionPolling()
	actionTimer = window.setInterval(() => {
		actionElapsed.value += 1
		void pollActionTask()
	}, 1000)
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number) {
	return Promise.race([
		promise,
		new Promise<T>((_, reject) => {
			window.setTimeout(() => reject(new Error(`启动请求超过 ${Math.round(timeoutMs / 1000)} 秒没有响应。`)), timeoutMs)
		}),
	])
}

function applyActionTask(task: LocalActionTask | null) {
	if (!task)
		return

	if (activeTaskId.value && task.id !== activeTaskId.value)
		return

	actionLog.value = task.log
	actionStep.value = task.stage
	actionElapsed.value = Math.floor(((task.endedAt || Date.now()) - task.startedAt) / 1000)
	actionBusy.value = task.status === 'running' ? task.action : ''

	if (task.status === 'success') {
		stopActionPolling()
		activeTaskId.value = ''
		if (task.action === 'sync')
			void refresh()
		showToast(task.action === 'publish' ? '构建和推送完成' : task.action === 'sync' ? '文章同步完成' : '构建完成')
	}

	if (task.status === 'error') {
		stopActionPolling()
		activeTaskId.value = ''
		showToast(task.error || '操作失败，请查看日志', 'error')
	}
}

async function pollActionTask() {
	try {
		const result = await $fetch<{ task: LocalActionTask | null }>('/api/local-actions')
		applyActionTask(result.task)
	}
	catch (error) {
		stopActionPolling()
		actionBusy.value = ''
		actionLog.value += `\n${error instanceof Error ? error.message : '读取任务状态失败'}`
		showToast('操作失败，请查看日志', 'error')
	}
}

async function runAction(action: 'build' | 'publish' | 'sync') {
	stopActionPolling()
	activeTaskId.value = ''
	actionBusy.value = action
	actionStep.value = '正在发送启动请求'
	actionElapsed.value = 0
	actionLog.value = '正在发送启动请求...\n'
	startStartupTimer()

	try {
		const result = await withTimeout(
			$fetch<{ task: LocalActionTask }>('/api/local-actions', {
				method: 'POST',
				body: {
					action,
					message: `update posts ${new Date().toISOString().slice(0, 10)}`,
				},
			}),
			15000,
		)
		activeTaskId.value = result.task.id
		applyActionTask(result.task)
		if (result.task.status === 'running')
			startTaskPolling()
	}
	catch (error) {
		stopActionPolling()
		actionBusy.value = ''
		actionLog.value += `\n${error instanceof Error ? error.message : '启动任务失败'}`
		showToast('启动任务失败，请查看日志', 'error')
	}
}

function toggleTheme() {
	theme.value = theme.value === 'dark' ? 'light' : 'dark'
	localStorage.setItem('blog-manager-theme', theme.value)
}
</script>

<template>
<div class="admin" :data-theme="theme">
	<aside v-if="!editorOpen" class="sidebar">
		<div class="sidebar-brand">
			<span class="brand-mark">文</span>
			<strong>文章管理</strong>
		</div>

		<nav class="nav-list">
			<button :class="{ active: section === 'posts' }" type="button" @click="setSection('posts')">
				<Icon name="tabler:layout-grid" />
				<span>所有文章</span>
				<b>{{ posts.length }}</b>
			</button>
			<button :class="{ active: section === 'drafts' }" type="button" @click="setSection('drafts')">
				<Icon name="tabler:edit" />
				<span>草稿箱</span>
				<b>{{ draftPosts.length }}</b>
			</button>
			<div class="nav-divider" />
			<button :class="{ active: section === 'categories' }" type="button" @click="setSection('categories')">
				<Icon name="tabler:folder" />
				<span>分类</span>
				<b>{{ categories.length }}</b>
			</button>
			<button :class="{ active: section === 'tags' }" type="button" @click="setSection('tags')">
				<Icon name="tabler:tags" />
				<span>标签</span>
				<b>{{ tags.length }}</b>
			</button>
			<div class="nav-divider" />
			<button :class="{ active: section === 'deploy' }" type="button" @click="setSection('deploy')">
				<Icon name="tabler:rocket" />
				<span>发布部署</span>
			</button>
		</nav>

		<div class="nav-footer">
			<a class="nav-action" href="/" target="_blank">
				<Icon name="tabler:eye" />
				预览站点
			</a>
			<span>奕者月生 · Nuxt Content</span>
		</div>
	</aside>

	<main v-if="!editorOpen" class="main">
		<header class="topbar">
			<h1>{{ pageTitle }}</h1>
			<div class="topbar-actions">
				<button class="btn btn-outline btn-sm" type="button" :disabled="refreshing" @click="refreshPosts">
					<Icon :name="refreshing ? 'tabler:loader-2' : 'tabler:refresh'" />
					{{ refreshing ? '刷新中' : '刷新' }}
				</button>
				<button class="btn btn-primary" type="button" @click="openNewPost">
					<Icon name="tabler:plus" />
					写文章
				</button>
			</div>
		</header>
		<div v-if="actionLog && section !== 'deploy'" class="inline-action-log">
			<p v-if="actionBusy" class="running-hint">
				{{ actionStep }}，已等待 {{ actionElapsed }} 秒。
			</p>
			<pre class="log-panel compact-log">{{ actionLog }}</pre>
		</div>

		<section v-if="section === 'posts' || section === 'drafts'" class="dashboard">
			<div class="stats-row">
				<div class="stat-card">
					<strong>{{ posts.length }}</strong>
					<span>文章总数</span>
				</div>
				<div class="stat-card">
					<strong>{{ publishedPosts.length }}</strong>
					<span>已发布</span>
				</div>
				<div class="stat-card">
					<strong>{{ draftPosts.length }}</strong>
					<span>草稿</span>
				</div>
				<div class="stat-card">
					<strong>{{ (totalWords / 1000).toFixed(1) }}k</strong>
					<span>总字数</span>
				</div>
			</div>

			<div class="search-bar">
				<Icon name="tabler:search" />
				<input v-model="search" placeholder="搜索文章标题、分类、标签..." type="search">
			</div>

			<p v-if="pending" class="empty-state">
				正在读取文章...
			</p>
			<div v-else-if="visiblePosts.length" class="posts-grid">
				<article
					v-for="post in visiblePosts"
					:key="post.file"
					class="post-card"
					@click="openPost(post)"
				>
					<div class="post-card-header">
						<h2>{{ post.title || '未命名文章' }}</h2>
						<span :class="post.draft ? 'badge badge-draft' : 'badge badge-published'">
							{{ post.draft ? '草稿' : '已发布' }}
						</span>
					</div>
					<p>{{ postSummary(post) }}</p>
					<div class="post-card-meta">
						<span><Icon name="tabler:calendar" />{{ post.date || '未设置日期' }}</span>
						<span><Icon name="tabler:file-text" />{{ stripMarkdown(post.body).length }} 字</span>
					</div>
					<div class="post-tags">
						<span v-for="tag in post.tags.slice(0, 4)" :key="tag">#{{ tag }}</span>
					</div>
					<div class="post-card-actions" @click.stop>
						<button class="btn btn-outline btn-sm" type="button" @click="openPost(post)">
							编辑
						</button>
						<button class="btn btn-danger btn-sm" type="button" @click="confirmPost = post">
							删除
						</button>
					</div>
				</article>
			</div>
			<div v-else class="empty-state">
				<h2>{{ section === 'drafts' ? '没有草稿' : '还没有文章' }}</h2>
				<p>{{ section === 'drafts' ? '保存为草稿的文章会出现在这里。' : '开始写第一篇文章吧。' }}</p>
				<button v-if="section === 'posts'" class="btn btn-primary" type="button" @click="openNewPost">
					写文章
				</button>
			</div>
		</section>

		<section v-else-if="section === 'categories'" class="taxonomy-grid">
			<button v-for="item in categories" :key="item.name" class="taxonomy-card" type="button" @click="section = 'posts'; search = item.name">
				<Icon name="tabler:folder" />
				<strong>{{ item.name }}</strong>
				<span>{{ item.count }} 篇</span>
			</button>
		</section>

		<section v-else-if="section === 'tags'" class="taxonomy-grid">
			<button v-for="item in tags" :key="item.name" class="taxonomy-card" type="button" @click="section = 'posts'; search = item.name">
				<Icon name="tabler:tag" />
				<strong>{{ item.name }}</strong>
				<span>{{ item.count }} 篇</span>
			</button>
		</section>

		<section v-else class="deploy-panel">
			<div class="deploy-card">
				<h2>同步文章</h2>
				<p>一般情况下不需要使用。只有当你在另一台电脑、线上仓库或其他编辑环境中发布/修改过文章，想把远程仓库里的最新内容拉回当前本地面板时，再点击同步。</p>
				<p>同步会执行安全的快进拉取：如果本地也有未提交改动或可能产生冲突，它会停止并在日志里提示，不会自动覆盖你的文章。</p>
				<div class="deploy-actions">
					<button class="btn btn-outline" type="button" :disabled="Boolean(actionBusy)" @click="runAction('sync')">
						<Icon :name="actionBusy === 'sync' ? 'tabler:loader-2' : 'tabler:cloud-download'" />
						{{ actionBusy === 'sync' ? '同步中' : '同步文章' }}
					</button>
				</div>
			</div>

			<div class="deploy-card">
				<h2>发布到仓库</h2>
				<p>“仅构建”会生成静态站点；“一键发布”会先构建，再提交并推送到当前 Git 远程仓库。</p>
				<div class="deploy-actions">
					<button class="btn btn-primary" type="button" :disabled="Boolean(actionBusy)" @click="runAction('build')">
						<Icon :name="actionBusy === 'build' ? 'tabler:loader-2' : 'tabler:hammer'" />
						{{ actionBusy === 'build' ? '构建中' : '仅构建' }}
					</button>
					<button class="btn btn-success" type="button" :disabled="Boolean(actionBusy)" @click="runAction('publish')">
						<Icon :name="actionBusy === 'publish' ? 'tabler:loader-2' : 'tabler:send'" />
						{{ actionBusy === 'publish' ? '发布中' : '一键发布' }}
					</button>
				</div>
				<p v-if="actionBusy" class="running-hint">
					{{ actionStep }}，已等待 {{ actionElapsed }} 秒。请不要重复点击，结束后会自动恢复按钮。
				</p>
			</div>
			<pre v-if="actionLog" class="log-panel">{{ actionLog }}</pre>
		</section>
	</main>

	<main v-else class="editor-page">
		<header class="page-header">
			<div class="page-header-left">
				<button class="btn btn-icon btn-outline" type="button" title="返回管理面板" @click="editorOpen = false">
					<Icon name="tabler:chevron-left" />
				</button>
				<h1>{{ editor.file ? '编辑文章' : '写文章' }}</h1>
			</div>
			<div class="page-header-right">
				<button class="btn btn-outline" type="button" :disabled="saving" @click="savePost(true)">
					<Icon name="tabler:device-floppy" />
					保存草稿
				</button>
				<button class="btn btn-primary" type="button" :disabled="saving" @click="savePost(false)">
					<Icon name="tabler:rocket" />
					发布
				</button>
			</div>
		</header>

		<div class="page-body">
			<div class="form-group">
				<input v-model="editor.title" class="edit-title" placeholder="文章标题..." autofocus>
			</div>

			<div class="form-row">
				<label class="form-group">
					<span>日期</span>
					<input v-model="editor.date" type="date">
				</label>
				<label class="form-group">
					<span>状态</span>
					<select v-model="editor.draft">
						<option :value="false">发布</option>
						<option :value="true">草稿</option>
					</select>
				</label>
			</div>

			<div class="form-row">
				<label class="form-group">
					<span>标签，逗号分隔</span>
					<input v-model="editor.tagText" placeholder="例如：技术, 生活">
				</label>
				<label class="form-group">
					<span>分类，逗号分隔</span>
					<input v-model="editor.categoryText" placeholder="例如：公告">
				</label>
			</div>

			<label v-if="!editor.file" class="form-group">
				<span>文件名，可留空自动生成</span>
				<input v-model="editor.slug" placeholder="my-post-slug">
			</label>

			<label class="form-group">
				<span>摘要描述</span>
				<textarea v-model="editor.description" rows="2" placeholder="简短描述..." />
			</label>

			<div class="form-group">
				<span class="label-text">正文，Markdown</span>
				<div class="md-toolbar">
					<button class="btn-heading" title="一级标题" type="button" @click="insertPrefix('# ')">
						H1
					</button>
					<button class="btn-heading" title="二级标题" type="button" @click="insertPrefix('## ')">
						H2
					</button>
					<button class="btn-heading" title="三级标题" type="button" @click="insertPrefix('### ')">
						H3
					</button>
					<span class="md-sep" />
					<button title="粗体" type="button" @click="insertMarkdown('**', '**')">
						<b>B</b>
					</button>
					<button title="斜体" type="button" @click="insertMarkdown('*', '*')">
						<i>I</i>
					</button>
					<button title="行内代码" type="button" @click="insertMarkdown('`', '`', 'code')">
						&lt;/&gt;
					</button>
					<button title="链接" type="button" @click="insertLink">
						<Icon name="tabler:link" />
					</button>
					<span class="md-sep" />
					<button title="引用" type="button" @click="insertPrefix('> ')">
						<Icon name="tabler:blockquote" />
					</button>
					<button title="无序列表" type="button" @click="insertPrefix('- ')">
						<Icon name="tabler:list" />
					</button>
					<button title="有序列表" type="button" @click="insertPrefix('1. ')">
						1.
					</button>
					<button title="分隔线" type="button" @click="insertHr">
						--
					</button>
					<button title="图片" type="button" @click="insertImage">
						<Icon name="tabler:photo" />
					</button>
				</div>
				<textarea
					ref="textareaRef"
					v-model="editor.content"
					class="edit-content"
					placeholder="开始写吧... 支持 Markdown 格式。选中文字再点工具栏按钮，可以快速格式化。"
					@keydown.ctrl.s.prevent="savePost(editor.draft)"
					@keydown.meta.s.prevent="savePost(editor.draft)"
				/>
			</div>
		</div>
	</main>

	<button class="btn-theme" type="button" title="切换主题" @click="toggleTheme">
		<Icon :name="theme === 'dark' ? 'tabler:moon' : 'tabler:sun'" />
	</button>

	<div v-if="confirmPost" class="confirm-overlay" @click.self="confirmPost = undefined">
		<div class="confirm-box">
			<h2>删除文章</h2>
			<p>确定删除「{{ confirmPost.title || confirmPost.file }}」吗？这个操作不能撤销。</p>
			<div class="confirm-actions">
				<button class="btn btn-outline" type="button" @click="confirmPost = undefined">
					取消
				</button>
				<button class="btn btn-danger" type="button" @click="deletePost(confirmPost)">
					确认删除
				</button>
			</div>
		</div>
	</div>

	<div v-if="toastMessage" :class="`toast toast-${toastType}`">
		{{ toastMessage }}
	</div>
</div>
</template>

<style scoped lang="scss">
.admin {
	--bg: #f0f2f5;
	--surface: #fff;
	--surface2: #f7f8fa;
	--text: #1a1a2e;
	--text2: #666;
	--text3: #999;
	--border: #e8e8ec;
	--accent: #4f6ef7;
	--accent-hover: #3d5ce5;
	--danger: #e74c3c;
	--danger-hover: #c0392b;
	--success: #27ae60;
	--warning: #f39c12;
	--shadow: 0 1px 3px rgba(0, 0, 0, 0.06), 0 1px 2px rgba(0, 0, 0, 0.04);
	--shadow-lg: 0 10px 40px rgba(0, 0, 0, 0.1);
	--radius: 12px;
	--radius-sm: 8px;
	--transition: 0.2s cubic-bezier(0.4, 0, 0.2, 1);

	display: flex;
	width: 100vw;
	min-height: 100vh;
	background: var(--bg);
	color: var(--text);
	font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans SC", sans-serif;
	transition: background var(--transition), color var(--transition);
}

.admin[data-theme="dark"] {
	--bg: #0f0f18;
	--surface: #1a1a28;
	--surface2: #222236;
	--text: #e8e8f0;
	--text2: #a0a0b8;
	--text3: #666680;
	--border: #2a2a3e;
	--shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
	--shadow-lg: 0 10px 40px rgba(0, 0, 0, 0.4);
}

button,
input,
textarea,
select {
	font: inherit;
}

button {
	border: 0;
	cursor: pointer;
}

.sidebar {
	position: sticky;
	top: 0;
	z-index: 10;
	display: flex;
	flex-direction: column;
	gap: 8px;
	width: 240px;
	height: 100vh;
	padding: 24px 16px;
	border-right: 1px solid var(--border);
	background: var(--surface);
}

.sidebar-brand {
	display: flex;
	align-items: center;
	gap: 10px;
	margin-bottom: 16px;
	padding: 8px 12px;
	color: var(--accent);
	font-size: 20px;
	font-weight: 700;
}

.brand-mark {
	display: grid;
	place-items: center;
	width: 30px;
	height: 30px;
	border-radius: 9px;
	background: var(--accent);
	color: #fff;
	font-weight: 800;
}

.nav-list {
	display: grid;
	gap: 4px;

	button {
		display: grid;
		grid-template-columns: 20px 1fr auto;
		align-items: center;
		gap: 10px;
		width: 100%;
		padding: 10px 12px;
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--text2);
		text-align: left;
		transition: all var(--transition);

		&:hover {
			background: var(--surface2);
			color: var(--text);
		}

		&.active {
			background: var(--accent);
			color: #fff;
		}

		b {
			font-size: 13px;
			font-weight: 500;
		}
	}
}

.nav-divider {
	height: 1px;
	margin: 8px 0;
	background: var(--border);
}

.nav-footer {
	display: grid;
	gap: 12px;
	margin-top: auto;
	padding: 8px 12px;
	color: var(--text3);
	font-size: 12px;
}

.nav-action {
	display: inline-flex;
	align-items: center;
	gap: 8px;
	color: var(--text2);
	text-decoration: none;
}

.main {
	flex: 1;
	max-height: 100vh;
	padding: 32px;
	overflow-y: auto;
}

.topbar,
.page-header {
	display: flex;
	align-items: center;
	justify-content: space-between;
}

.topbar {
	margin-bottom: 28px;

	h1 {
		font-size: 24px;
		font-weight: 700;
	}
}

.topbar-actions,
.page-header-right,
.deploy-actions {
	display: flex;
	gap: 10px;
	flex-wrap: wrap;
}

.btn {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: 6px;
	padding: 10px 18px;
	border-radius: var(--radius-sm);
	font-size: 14px;
	font-weight: 500;
	transition: all var(--transition);

	&:disabled {
		cursor: not-allowed;
		opacity: 0.6;
	}
}

.btn-primary {
	background: var(--accent);
	color: #fff;

	&:hover {
		background: var(--accent-hover);
		box-shadow: 0 4px 12px rgba(79, 110, 247, 0.35);
		transform: translateY(-1px);
	}
}

.btn-outline {
	border: 1px solid var(--border);
	background: transparent;
	color: var(--text);

	&:hover {
		border-color: var(--accent);
		background: var(--surface2);
	}
}

.btn-danger {
	background: var(--danger);
	color: #fff;

	&:hover {
		background: var(--danger-hover);
	}
}

.btn-success {
	background: var(--success);
	color: #fff;
}

.btn-sm {
	padding: 6px 12px;
	font-size: 13px;
}

.btn-icon {
	width: 36px;
	height: 36px;
	padding: 0;
	border-radius: 50%;
}

.stats-row {
	display: grid;
	grid-template-columns: repeat(4, 1fr);
	gap: 16px;
	margin-bottom: 28px;
}

.stat-card,
.post-card,
.taxonomy-card,
.deploy-card {
	border: 1px solid var(--border);
	border-radius: var(--radius);
	background: var(--surface);
	box-shadow: var(--shadow);
	transition: all var(--transition);
}

.stat-card {
	padding: 20px;

	strong {
		display: block;
		color: var(--accent);
		font-size: 32px;
		line-height: 1.1;
	}

	span {
		display: block;
		margin-top: 4px;
		color: var(--text3);
		font-size: 13px;
	}
}

.search-bar {
	display: flex;
	align-items: center;
	gap: 10px;
	margin-bottom: 20px;
	padding: 0 14px;
	border: 1px solid var(--border);
	border-radius: var(--radius-sm);
	background: var(--surface2);
	color: var(--text3);

	input {
		flex: 1;
		min-width: 0;
		height: 42px;
		border: 0;
		outline: 0;
		background: transparent;
		color: var(--text);
	}
}

.posts-grid {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
	gap: 16px;
}

.post-card {
	position: relative;
	display: grid;
	gap: 12px;
	padding: 20px;
	overflow: hidden;
	cursor: pointer;

	&::before {
		position: absolute;
		top: 0;
		left: 0;
		width: 4px;
		height: 100%;
		background: var(--accent);
		content: "";
		opacity: 0;
		transition: opacity var(--transition);
	}

	&:hover {
		border-color: var(--accent);
		box-shadow: var(--shadow-lg);
		transform: translateY(-2px);

		&::before {
			opacity: 1;
		}

		.post-card-actions {
			opacity: 1;
		}
	}

	p {
		display: -webkit-box;
		margin: 0;
		overflow: hidden;
		color: var(--text2);
		font-size: 13px;
		line-height: 1.6;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
	}
}

.post-card-header {
	display: flex;
	align-items: flex-start;
	justify-content: space-between;
	gap: 10px;

	h2 {
		display: -webkit-box;
		margin: 0;
		overflow: hidden;
		font-size: 16px;
		line-height: 1.4;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
	}
}

.badge {
	flex: 0 0 auto;
	padding: 2px 8px;
	border-radius: 999px;
	font-size: 12px;
	font-weight: 600;
}

.badge-published {
	background: #e8f5e9;
	color: var(--success);
}

.badge-draft {
	background: #fff3e0;
	color: var(--warning);
}

.post-card-meta,
.post-tags {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: 10px;
	color: var(--text3);
	font-size: 12px;

	span {
		display: inline-flex;
		align-items: center;
		gap: 4px;
	}
}

.post-tags span {
	padding: 3px 8px;
	border-radius: 5px;
	background: var(--surface2);
}

.post-card-actions {
	display: flex;
	gap: 6px;
	opacity: 0;
	transition: opacity var(--transition);
}

.empty-state {
	display: grid;
	place-items: center;
	gap: 10px;
	padding: 60px 20px;
	color: var(--text3);
	text-align: center;

	h2 {
		margin: 0;
		color: var(--text2);
		font-size: 18px;
	}

	p {
		margin: 0 0 10px;
	}
}

.taxonomy-grid {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
	gap: 16px;
}

.taxonomy-card {
	display: grid;
	grid-template-columns: 22px 1fr auto;
	align-items: center;
	gap: 10px;
	padding: 18px;
	color: var(--text);
	text-align: left;

	&:hover {
		border-color: var(--accent);
		box-shadow: var(--shadow-lg);
		transform: translateY(-2px);
	}

	span {
		color: var(--text3);
	}
}

.deploy-panel {
	display: grid;
	gap: 16px;
	max-width: 680px;
}

.inline-action-log {
	display: grid;
	gap: 10px;
	margin-bottom: 20px;
}

.deploy-card {
	display: grid;
	gap: 12px;
	padding: 24px;

	h2 {
		margin: 0;
		font-size: 18px;
	}

	p {
		margin: 0;
		color: var(--text2);
		line-height: 1.7;
	}
}

.running-hint {
	margin: 0;
	padding: 10px 12px;
	border-radius: var(--radius-sm);
	background: var(--surface2);
	color: var(--text2);
	font-size: 13px;
}

.log-panel {
	max-height: 340px;
	padding: 16px;
	overflow: auto;
	border-radius: var(--radius-sm);
	background: #1a1a2e;
	color: #a0ffa0;
	font-family: "SF Mono", Consolas, monospace;
	font-size: 12px;
	line-height: 1.6;
	white-space: pre-wrap;
	word-break: break-word;
}

.compact-log {
	max-height: 180px;
}

.editor-page {
	flex: 1;
	min-height: 100vh;
	background: var(--bg);
}

.page-header {
	position: sticky;
	top: 0;
	z-index: 10;
	height: 56px;
	padding: 0 28px;
	border-bottom: 1px solid var(--border);
	background: var(--surface);
}

.page-header-left {
	display: flex;
	align-items: center;
	gap: 10px;

	h1 {
		margin: 0;
		font-size: 16px;
		font-weight: 600;
	}
}

.page-body {
	max-width: 860px;
	margin: 0 auto;
	padding: 28px 24px;
}

.form-group {
	display: flex;
	flex-direction: column;
	gap: 6px;
	margin-bottom: 16px;
	color: var(--text2);
	font-size: 13px;
	font-weight: 500;

	input,
	textarea,
	select {
		width: 100%;
		padding: 10px 14px;
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		outline: none;
		background: var(--surface2);
		color: var(--text);
		font-size: 14px;
		transition: border-color var(--transition);

		&:focus {
			border-color: var(--accent);
		}
	}
}

.form-row {
	display: grid;
	grid-template-columns: 1fr 1fr;
	gap: 16px;
}

.edit-title {
	border: 0 !important;
	border-bottom: 2px solid var(--border) !important;
	border-radius: 0 !important;
	background: transparent !important;
	font-size: 22px !important;
	font-weight: 700;

	&:focus {
		border-bottom-color: var(--accent) !important;
	}
}

.label-text {
	color: var(--text2);
}

.md-toolbar {
	display: flex;
	flex-wrap: wrap;
	gap: 2px;
	padding: 6px 8px;
	border: 1px solid var(--border);
	border-bottom: 0;
	border-radius: var(--radius-sm) var(--radius-sm) 0 0;
	background: var(--surface2);

	button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 32px;
		height: 32px;
		padding: 0;
		border: 1px solid transparent;
		border-radius: 6px;
		background: transparent;
		color: var(--text2);
		font-family: monospace;
		font-size: 14px;
		transition: all 0.15s;

		&:hover {
			border-color: var(--border);
			background: var(--surface);
			color: var(--text);
		}

		&:active {
			border-color: var(--accent);
			background: var(--accent);
			color: #fff;
		}
	}

	.btn-heading {
		font-family: inherit;
		font-size: 13px;
		font-weight: 700;
	}
}

.md-sep {
	align-self: stretch;
	width: 1px;
	margin: 4px 6px;
	background: var(--border);
}

.edit-content {
	min-height: 460px;
	border-top: 0 !important;
	border-radius: 0 0 var(--radius-sm) var(--radius-sm) !important;
	font-family: "SF Mono", "Fira Code", Consolas, monospace;
	line-height: 1.8;
	resize: vertical;
}

.btn-theme {
	position: fixed;
	right: 24px;
	bottom: 24px;
	z-index: 100;
	display: grid;
	place-items: center;
	width: 44px;
	height: 44px;
	border: 1px solid var(--border);
	border-radius: 50%;
	background: var(--surface);
	color: var(--text);
	box-shadow: var(--shadow-lg);
	transition: all var(--transition);

	&:hover {
		transform: scale(1.08);
	}
}

.toast {
	position: fixed;
	top: 20px;
	right: 20px;
	z-index: 200;
	max-width: 400px;
	padding: 14px 20px;
	border: 1px solid var(--border);
	border-radius: var(--radius-sm);
	background: var(--surface);
	box-shadow: var(--shadow-lg);
	color: var(--text);
	font-size: 14px;
	animation: slide-in 0.3s;
}

.toast-success {
	border-left: 4px solid var(--success);
}

.toast-error {
	border-left: 4px solid var(--danger);
}

.confirm-overlay {
	position: fixed;
	inset: 0;
	z-index: 150;
	display: flex;
	align-items: center;
	justify-content: center;
	background: rgba(0, 0, 0, 0.45);
}

.confirm-box {
	display: grid;
	gap: 14px;
	width: min(400px, calc(100vw - 32px));
	padding: 28px;
	border-radius: var(--radius);
	background: var(--surface);
	box-shadow: var(--shadow-lg);
	text-align: center;

	h2 {
		margin: 0;
		font-size: 18px;
	}

	p {
		margin: 0;
		color: var(--text2);
		font-size: 14px;
		line-height: 1.6;
	}
}

.confirm-actions {
	display: flex;
	justify-content: center;
	gap: 10px;
}

@keyframes slide-in {
	from {
		opacity: 0;
		transform: translateX(40px);
	}

	to {
		opacity: 1;
		transform: translateX(0);
	}
}

@media (max-width: 900px) {
	.admin {
		display: block;
	}

	.sidebar {
		position: static;
		width: 100%;
		height: auto;
	}

	.main {
		max-height: none;
		padding: 20px;
	}

	.stats-row,
	.form-row {
		grid-template-columns: 1fr;
	}

	.posts-grid,
	.taxonomy-grid {
		grid-template-columns: 1fr;
	}

	.page-header {
		height: auto;
		align-items: flex-start;
		gap: 12px;
		padding: 12px 16px;
	}

	.page-body {
		padding: 18px 16px;
	}
}
</style>
