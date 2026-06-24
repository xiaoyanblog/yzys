<script setup lang="ts">
const route = useRoute()

const username = ref('')
const password = ref('')
const loading = ref(false)
const errorMessage = ref('')

const nextPath = computed(() => {
	const value = Array.isArray(route.query.next) ? route.query.next[0] : route.query.next
	return value?.startsWith('/') && !value.startsWith('//') ? value : '/manage'
})

useSeoMeta({
	title: '管理登录',
	robots: 'noindex,nofollow',
})

async function login() {
	if (!username.value.trim() || !password.value) {
		errorMessage.value = '请输入用户名和密码。'
		return
	}

	loading.value = true
	errorMessage.value = ''

	try {
		await $fetch('/api/admin-login', {
			method: 'POST',
			body: {
				password: password.value,
				username: username.value.trim(),
			},
		})
		await navigateTo(nextPath.value, { replace: true })
	}
	catch (error) {
		errorMessage.value = error instanceof Error ? error.message : '登录失败，请重试。'
	}
	finally {
		loading.value = false
	}
}
</script>

<template>
<main class="login-shell">
	<div class="background">
		<div class="aurora aurora-one" />
		<div class="aurora aurora-two" />
		<div class="grid" />
	</div>

	<section class="login-panel">
		<div class="brand">
			<span class="brand-mark">G</span>
			<div>
				<p>GSS Console</p>
				<h1>文章管理后台</h1>
			</div>
		</div>

		<form class="login-form" @submit.prevent="login">
			<label>
				<span>用户名</span>
				<input v-model="username" autocomplete="username" autofocus placeholder="输入管理员账号">
			</label>

			<label>
				<span>密码</span>
				<input v-model="password" autocomplete="current-password" placeholder="输入管理员密码" type="password">
			</label>

			<p v-if="errorMessage" class="error">
				{{ errorMessage }}
			</p>

			<button type="submit" :disabled="loading">
				<Icon :name="loading ? 'tabler:loader-2' : 'tabler:login-2'" />
				{{ loading ? '正在登录' : '进入后台' }}
			</button>
		</form>
	</section>
</main>
</template>

<style scoped lang="scss">
.login-shell {
	position: relative;
	display: grid;
	place-items: center;
	width: 100vw;
	min-height: 100vh;
	padding: 32px;
	overflow: hidden;
	background:
		linear-gradient(135deg, rgba(6, 12, 28, 0.96), rgba(13, 29, 53, 0.88)),
		url("https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=2200&q=80") center / cover;
	color: #f7fbff;
	font-family: Inter, "Noto Sans SC", system-ui, sans-serif;
}

.background {
	position: absolute;
	inset: 0;
	pointer-events: none;
}

.aurora {
	position: absolute;
	filter: blur(42px);
	opacity: 0.72;
}

.aurora-one {
	top: 8%;
	right: 8%;
	width: 360px;
	height: 360px;
	border-radius: 50%;
	background: rgba(66, 211, 255, 0.45);
}

.aurora-two {
	bottom: 10%;
	left: 6%;
	width: 440px;
	height: 300px;
	border-radius: 999px;
	background: rgba(88, 111, 255, 0.42);
}

.grid {
	position: absolute;
	inset: 0;
	background-image:
		linear-gradient(rgba(255, 255, 255, 0.08) 1px, transparent 1px),
		linear-gradient(90deg, rgba(255, 255, 255, 0.08) 1px, transparent 1px);
	background-size: 72px 72px;
	mask-image: linear-gradient(to bottom, rgba(0, 0, 0, 0.62), transparent 78%);
}

.login-panel {
	position: relative;
	z-index: 1;
	width: min(480px, 100%);
	padding: 36px;
	border: 1px solid rgba(255, 255, 255, 0.18);
	border-radius: 8px;
	background: rgba(8, 18, 34, 0.72);
	box-shadow: 0 28px 90px rgba(0, 0, 0, 0.42);
	backdrop-filter: blur(18px);
}

.brand {
	display: flex;
	align-items: center;
	gap: 16px;
	margin-bottom: 30px;
}

.brand-mark {
	display: grid;
	place-items: center;
	width: 52px;
	height: 52px;
	border: 1px solid rgba(255, 255, 255, 0.26);
	border-radius: 8px;
	background: linear-gradient(135deg, #5bd6ff, #6d7cff);
	color: #071326;
	font-size: 26px;
	font-weight: 900;
}

.brand p {
	margin: 0 0 4px;
	color: rgba(239, 248, 255, 0.64);
	font-size: 13px;
	text-transform: uppercase;
}

.brand h1 {
	margin: 0;
	color: #fff;
	font-size: 30px;
	line-height: 1.18;
}

.login-form {
	display: grid;
	gap: 18px;
}

label {
	display: grid;
	gap: 8px;
	color: rgba(241, 247, 255, 0.78);
	font-size: 14px;
	font-weight: 700;
}

input {
	width: 100%;
	height: 52px;
	padding: 0 16px;
	border: 1px solid rgba(255, 255, 255, 0.16);
	border-radius: 8px;
	outline: none;
	background: rgba(255, 255, 255, 0.1);
	color: #fff;
	font: inherit;
	transition: border-color 0.2s, background 0.2s, box-shadow 0.2s;
}

input::placeholder {
	color: rgba(236, 244, 255, 0.44);
}

input:focus {
	border-color: rgba(91, 214, 255, 0.82);
	background: rgba(255, 255, 255, 0.14);
	box-shadow: 0 0 0 4px rgba(91, 214, 255, 0.14);
}

.error {
	margin: -4px 0 0;
	color: #ffb6bd;
	font-size: 13px;
}

button {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: 8px;
	height: 54px;
	margin-top: 6px;
	border: 0;
	border-radius: 8px;
	background: linear-gradient(135deg, #65d7ff, #6f7dff);
	color: #061120;
	cursor: pointer;
	font: inherit;
	font-size: 16px;
	font-weight: 900;
	transition: transform 0.2s, box-shadow 0.2s, opacity 0.2s;
}

button:hover:not(:disabled) {
	box-shadow: 0 16px 36px rgba(91, 129, 255, 0.36);
	transform: translateY(-1px);
}

button:disabled {
	cursor: not-allowed;
	opacity: 0.72;
}

@media (max-width: 560px) {
	.login-shell {
		padding: 20px;
	}

	.login-panel {
		padding: 26px 22px;
	}

	.brand {
		align-items: flex-start;
	}

	.brand h1 {
		font-size: 25px;
	}
}
</style>
