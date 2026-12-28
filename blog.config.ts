import type { FeedEntry } from './app/types/feed'

const basicConfig = {
	title: '奕者月生',
	subtitle: '记录技术、生活与折腾。',
	description: '奕者月生的个人博客，记录生活、文字与长期保存的想法。',
	author: {
		name: '奕者月生',
		avatar: '/yizhe-yuesheng.jpg',
		email: '2981779683@qq.com',
		homepage: '/',
	},
	copyright: {
		abbr: 'CC BY-NC-SA 4.0',
		name: '署名-非商业性使用-相同方式共享 4.0 国际',
		url: 'https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans',
	},
	favicon: '/yizhe-yuesheng.jpg',
	language: 'zh-CN',
	timeEstablished: '2026-12-27',
	timeZone: 'Asia/Shanghai',
	url: 'https://blog.yangss3.cv/',
	defaultCategory: '未分类',
}

const blogConfig = {
	...basicConfig,

	article: {
		categories: {
			[basicConfig.defaultCategory]: { icon: 'tabler:circle-dashed' },
			技术: { icon: 'tabler:code', color: '#3478f6' },
			生活: { icon: 'tabler:leaf', color: '#20a66a' },
			随笔: { icon: 'tabler:pencil', color: '#a855f7' },
		},
		types: {
			tech: {},
			story: {},
		},
		order: {
			date: '创建日期',
			updated: '更新日期',
		},
		useRandomPremalink: false,
		hidePostPrefix: true,
		robotsNotIndex: ['/preview', '/previews/*'],
	},

	feed: {
		limit: 50,
		enableStyle: true,
	},

	scripts: [],

	twikoo: {
		envId: '',
		preload: '',
	},
}

export const myFeed: FeedEntry = {
	author: blogConfig.author.name,
	sitenick: '奕者月生',
	title: blogConfig.title,
	desc: blogConfig.subtitle || blogConfig.description,
	link: '/',
	feed: new URL('/atom.xml', blogConfig.url).toString(),
	icon: blogConfig.favicon,
	avatar: blogConfig.author.avatar,
	archs: ['Nuxt', 'Clarity'],
	date: blogConfig.timeEstablished,
	comment: '这是奕者月生的博客。',
}

export default blogConfig
