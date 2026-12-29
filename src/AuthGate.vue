<script setup>
import { ref, onMounted, onUnmounted, nextTick } from 'vue'
import { showToast } from 'vant'
import { supabase } from './supabase'
import { setVerifiedIdentity } from './identity'
import { clearCloudCache, prepareCloudCache } from './utils/sync'
import App from './App.vue'

const checking = ref(true)
const signingIn = ref(false)
const signingOut = ref(false)
const approvedUser = ref(null)
const email = ref('')
const password = ref('')
const message = ref('')
let subscription
let revision = 0

function ignoreLegacyIdentity() {
  try {
    localStorage.removeItem('my-space-identity')
    const url = new URL(window.location.href)
    if (url.searchParams.has('user')) {
      url.searchParams.delete('user')
      window.history.replaceState(window.history.state, '', url)
    }
  } catch { /* 历史链接不会决定身份 */ }
}

function lockSpace() {
  approvedUser.value = null
  clearCloudCache()
  // 先卸载依赖身份的页面，避免子组件在卸载前访问空身份。
  nextTick(() => {
    if (!approvedUser.value) {
      setVerifiedIdentity(null)
      clearCloudCache()
    }
  })
}

async function verifySession(session, version) {
  if (version !== revision) return
  if (!session) {
    lockSpace()
    checking.value = false
    return
  }
  if (approvedUser.value !== session.user.id) {
    if (approvedUser.value) lockSpace()
    checking.value = true
  }
  // getUser 向 Auth 服务验证身份；成员表的 RLS 只允许查询自己的映射。
  try {
    const { data: authData, error: authError } = await supabase.auth.getUser(session.access_token)
    if (version !== revision) return
    if (authError || authData.user?.id !== session.user.id) throw new Error('invalid session')

    const { data, error } = await supabase
      .from('couple_members')
      .select('profile_id')
      .eq('user_id', authData.user.id)
      .maybeSingle()
    if (version !== revision) return
    if (error) throw error
    if (data?.profile_id !== 'user_a' && data?.profile_id !== 'user_b') {
      message.value = '该账号未被授权访问双人空间。'
      lockSpace()
      checking.value = false
      await supabase.auth.signOut({ scope: 'local' })
      return
    }

    prepareCloudCache(authData.user.id)
    setVerifiedIdentity(data.profile_id)
    approvedUser.value = authData.user.id
    message.value = ''
  } catch {
    if (version !== revision) return
    lockSpace()
    message.value = '无法验证账号权限，请确认网络连接后重新登录。'
  } finally {
    if (version === revision) checking.value = false
  }
}

onMounted(() => {
  ignoreLegacyIdentity()
  // 不在 onAuthStateChange 回调内直接 await Supabase，防止 auth lock 死锁。
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    const version = ++revision
    if (!session) {
      lockSpace()
      checking.value = false
      return
    }
    if (approvedUser.value && approvedUser.value !== session.user.id) lockSpace()
    setTimeout(() => verifySession(session, version), 0)
  })
  subscription = data.subscription
})
onUnmounted(() => {
  revision++
  subscription?.unsubscribe()
})

async function login() {
  if (signingIn.value || checking.value || !email.value.trim() || !password.value) return
  signingIn.value = true
  message.value = ''
  try {
    const { error } = await supabase.auth.signInWithPassword({ email: email.value.trim(), password: password.value })
    if (error) message.value = '邮箱或密码不正确，或账号未启用。'
  } catch {
    message.value = '登录失败，请稍后重试。'
  } finally {
    password.value = ''
    signingIn.value = false
  }
}

async function logout() {
  if (signingOut.value) return
  signingOut.value = true
  try {
    // 本机退出，不影响对方或同一账号的其他设备。
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    if (error) throw error
    revision++
    lockSpace()
    checking.value = false
    email.value = ''
    message.value = ''
  } catch {
    showToast('退出登录失败，请检查网络后重试。')
  } finally {
    signingOut.value = false
  }
}
</script>

<template>
  <App v-if="approvedUser" :key="approvedUser" @sign-out="logout" />
  <main v-else class="private-entry">
    <section class="entry-card" aria-labelledby="entry-title">
      <p class="entry-kicker">HloveL · Exclusive Love Space</p>
      <h1 id="entry-title">专属秘密基地</h1>
      <p v-if="checking" role="status">正在验证账号权限…</p>
      <form v-else @submit.prevent="login">
        <p>只有已授权的两个账号可以进入。</p>
        <label for="auth-email">邮箱</label>
        <input id="auth-email" v-model="email" type="email" autocomplete="username" required :disabled="signingIn" />
        <label for="auth-password">密码</label>
        <input id="auth-password" v-model="password" type="password" autocomplete="current-password" required :disabled="signingIn" />
        <p v-if="message" class="entry-error" role="alert">{{ message }}</p>
        <button type="submit" :disabled="signingIn">{{ signingIn ? '登录中…' : '登录' }}</button>
      </form>
    </section>
  </main>
</template>

<style scoped>
.private-entry { display: grid; place-items: center; height: 100%; overflow-y: auto; padding: 24px; box-sizing: border-box; background: radial-gradient(circle at top left, #ffebef, #edf4ff); color: #353040; }
.entry-card { width: 100%; max-width: 380px; box-sizing: border-box; padding: 28px; background: rgba(255,255,255,.9); border-radius: 26px; box-shadow: 0 18px 54px #70566822; }
.entry-kicker { font-size: 12px; letter-spacing: 1px; color: #82697d; }
.entry-card h1 { margin: 8px 0 16px; font-size: 27px; }
.entry-card p { line-height: 1.6; }
.entry-card label { display: block; margin-top: 16px; margin-bottom: 6px; font-weight: 600; }
.entry-card input { box-sizing: border-box; width: 100%; padding: 12px; border: 1px solid #d8d2dc; border-radius: 12px; background: #fff; color: #25212a; font-size: 16px; }
.entry-card button { margin-top: 22px; width: 100%; padding: 13px; border-radius: 14px; border: 0; background: #c94a7b; color: white; font-weight: 600; font-size: 16px; }
.entry-card button:disabled { opacity: .6; }
.entry-error { color: #9f163f; font-size: 14px; }
</style>
