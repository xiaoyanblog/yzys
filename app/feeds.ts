import type { FeedGroup } from '../app/types/feed'
import { myFeed } from '../blog.config'

export default [
	{
		name: '奕者月生',
		desc: '博客和常读站点。',
		entries: [
			myFeed,
		],
	},
] satisfies FeedGroup[]
