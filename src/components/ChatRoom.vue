<script setup>
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { showToast, showDialog, showImagePreview } from 'vant'
import { supabase } from '../supabase'
import { identity, identityProfiles, nameOf } from '../identity'
import { formatTime, getTimestamp } from '../utils/time'
import { pickImages, compressImage, isImageContent, vibrate } from '../utils/image'

const props = defineProps({
  active: { type: Boolean, default: true },
})
const emit = defineEmits(['switch-role', 'chat-read', 'leave'])

const messages = ref([])
const input = ref('')
const sending = ref(false)
const listRef = ref(null)
const pendingText = ref('')
const awayFromBottom = ref(false)
const unseen = ref(0)
function onListScroll() {
  const el = listRef.value
  if (!el) return
  awayFromBottom.value = el.scrollHeight - el.scrollTop - el.clientHeight > 90
  if (!awayFromBottom.value) unseen.value = 0
  if (el.scrollTop < 45 && messages.value.length) getMoreHistory()
}
function received(n) {
  if (awayFromBottom.value || isLoadingHistory.value) unseen.value += n
  else scrollToBottom()
}
const chatBg = ref('')
const isLoadingHistory = ref(false)
const isHistoryOver = ref(false)
const failedContent = ref('')
let channel = null
let longPressTimer = null
let deletingMsgId = null
let pollTimer = null
let lastActionTime = 0
let lastSentAt = 0
let saveTimer = null

// 男女统一使用 linda 的治愈系 UI，不再区分 male/female 双主题
const themeClass = computed(() => 'theme-female')

// 壁纸背景：默认使用内置生日合影图，用户自定义壁纸时覆盖
const DEFAULT_BG = '/static/photo-birthday.jpg'
const backgroundStyle = computed(() => {
  const bg = chatBg.value || DEFAULT_BG
  return { backgroundImage: `url(${bg})` }
})

const petTag = /^「(?:小智|小橘·小智)」/
function isPet(msg) {
  return msg.sender === 'user_b' && petTag.test(msg.content || '')
}
function isSelf(msg) {
  return !isPet(msg) && msg.sender === identity.value
}

// 消息归一化：统一 create_time 毫秒 + HH:MM 显示时间
// 注意：解析失败时不再用 Date.now() 伪造时间（那会导致去重 key 错乱 + 时间显示错误）
function normalizeMessage(item = {}) {
  const ts = getTimestamp(item.created_at || item.create_time)
  return { ...item, create_time: ts, time: ts ? formatTime(ts) : '' }
}

function scrollToBottom() {
  unseen.value = 0
  awayFromBottom.value = false
  nextTick(() => {
    setTimeout(() => {
      if (listRef.value && !awayFromBottom.value) listRef.value.scrollTop = listRef.value.scrollHeight
    }, 60)
  })
}

// iOS 键盘弹起时视口高度变化，自动触底
function onViewportResize() {
  if (!awayFromBottom.value) scrollToBottom()
}

function activeTouch() {
  lastActionTime = Date.now()
}

// ---- 本地缓存（防白屏；图片 dataURL 过大不入缓存，避免 JSON 解析卡顿与 localStorage 爆仓） ----
function saveToLocal() {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    try {
      const slim = messages.value
        .slice(-200)
        .map((m) => (typeof m.content === 'string' && m.content.length > 30000 ? { ...m, content: '[图片]' } : m))
      localStorage.setItem('chat_history_cache', JSON.stringify(slim))
    } catch (e) {
      console.warn('缓存聊天记录失败', e)
    }
  }, 300)
}

function loadFromLocal() {
  try {
    const local = JSON.parse(localStorage.getItem('chat_history_cache') || '[]')
    if (Array.isArray(local) && local.length > 0) {
      // 按 id 去重（历史 bug 可能写入过重复消息），并重新归一化修复时间
      const seen = new Set()
      messages.value = local
        .filter((m) => {
          const key = m.id != null ? m.id : `${m.create_time}_${m.sender}`
          if (seen.has(key)) return false
          seen.add(key)
          return true
        })
        .map(normalizeMessage)
        .filter((m) => m.create_time > 0)
        .sort((a, b) => a.create_time - b.create_time)
      scrollToBottom()
    }
  } catch (e) {
    /* 忽略损坏缓存 */
  }
}

// ---- 拉取新消息（容错：-60 秒重叠窗口 + 双重去重） ----
async function fetchNewMessages() {
  try {
    let query
    if (messages.value.length > 0) {
      const lastMsg = messages.value[messages.value.length - 1]
      if (lastMsg.create_time) {
        const safeTime = lastMsg.create_time - 60000
        query = supabase
          .from('messages')
          .select('*')
          .gt('created_at', new Date(safeTime).toISOString())
          .order('created_at', { ascending: true })
          .limit(100)
      }
    }
    if (!query) {
      query = supabase.from('messages').select('*').order('created_at', { ascending: false }).limit(200)
    }
    const { data, error } = await query
    if (error) throw error
    let newData = (data || []).map(normalizeMessage)
    if (messages.value.length === 0 && newData.length > 0 && newData[0].create_time > newData[newData.length - 1].create_time) {
      newData = newData.reverse()
    }
    if (newData.length > 0) {
      const existIds = new Set(messages.value.filter((m) => m.id != null).map((m) => m.id))
      const existKeys = new Set(messages.value.map((m) => `${m.create_time}_${m.sender}`))
      const realNewMsgs = newData.filter((m) => {
        if (m.id != null) return !existIds.has(m.id)
        return !existKeys.has(`${m.create_time}_${m.sender}`)
      })
      // 用服务端数据回填缓存中的 [图片] 占位（图片 dataURL 未入本地缓存）
      newData.forEach((m) => {
        if (m.id != null && typeof m.content === 'string' && m.content.startsWith('data:image')) {
          const idx = messages.value.findIndex((x) => x.id === m.id && x.content === '[图片]')
          if (idx > -1) messages.value.splice(idx, 1, normalizeMessage(m))
        }
      })
      if (realNewMsgs.length > 0) {
        messages.value = [...messages.value, ...realNewMsgs].sort((a, b) => a.create_time - b.create_time)
        saveToLocal()
        received(realNewMsgs.length)
        activeTouch()
      }
    }
  } catch (err) {
    console.error('拉取消息失败:', err)
  }
}

// ---- 回填缓存里的图片占位 ----
// 大 dataURL 不进 localStorage（防缓存爆仓），启动时按 id 精准取回真实图片；
// 只请求占位那几条，不额外全量拉取，增量同步策略保持不变。
async function rehydratePlaceholders() {
  try {
    const placeholders = messages.value.filter((m) => m.id != null && m.content === '[图片]')
    if (placeholders.length === 0) return
    const ids = placeholders.map((m) => m.id)
    const { data, error } = await supabase.from('messages').select('*').in('id', ids)
    if (error) return
    ;(data || []).forEach((m) => {
      if (typeof m.content === 'string' && m.content.startsWith('data:image')) {
        const idx = messages.value.findIndex((x) => x.id === m.id && x.content === '[图片]')
        if (idx > -1) messages.value.splice(idx, 1, normalizeMessage(m))
      }
    })
    scrollToBottom()
  } catch (e) {
    console.warn('图片占位回填失败', e)
  }
}

// ---- 上滑加载历史（每页 20 条） ----
async function getMoreHistory(force = false) {
  if (isLoadingHistory.value || isHistoryOver.value || messages.value.length === 0) return
  const el = listRef.value
  if (!el || (!force && el.scrollTop > 45)) return
  isLoadingHistory.value = true
  try {
    const oldestTime = messages.value[0].create_time
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .lt('created_at', messages.value[0].created_at || new Date(oldestTime).toISOString())
      .order('created_at', { ascending: false })
      .limit(20)
    if (error) throw error
    const oldData = (data || []).map(normalizeMessage).reverse()
    if (oldData.length > 0) {
      const prevHeight = el.scrollHeight
      const prevTop = el.scrollTop
      messages.value = [...oldData, ...messages.value].sort((a, b) => a.create_time - b.create_time)
      saveToLocal()
      // 保持视口停留在原位置
      nextTick(() => {
        el.scrollTop = prevTop + el.scrollHeight - prevHeight
      })
    } else {
      isHistoryOver.value = true
    }
  } catch (err) {
    console.error('加载历史失败:', err)
  } finally {
    isLoadingHistory.value = false
  }
}

// ---- 实时订阅：毫秒级同步双人消息 ----
function handleInsert(payload) {
  const msg = normalizeMessage(payload.new)
  if (messages.value.some((m) => m.id === msg.id)) return
  messages.value.push(msg)
  saveToLocal()
  received(1)
  activeTouch()
}

// ---- 自适应轮询（活跃 3s / 静默 15s，兜底实时断线） ----
function startPolling() {
  stopPolling()
  const delay = Date.now() - lastActionTime < 60000 ? 3000 : 15000
  pollTimer = setTimeout(() => {
    if (props.active) fetchNewMessages()
    startPolling()
  }, delay)
}
function stopPolling() {
  if (pollTimer) {
    clearTimeout(pollTimer)
    pollTimer = null
  }
}

// 发送/拉取回调统一入口：按 id 查重后再入列（防止轮询/realtime 已先插入同一案消息）
function appendMessage(raw) {
  const msg = normalizeMessage(raw)
  if (msg.id != null) {
    const idx = messages.value.findIndex((m) => m.id === msg.id)
    if (idx > -1) {
      messages.value.splice(idx, 1, msg) // 已存在则用服务端权威数据覆盖
      return
    }
  } else if (messages.value.some((m) => m.create_time === msg.create_time && m.sender === msg.sender)) {
    return
  }
  messages.value.push(msg)
  saveToLocal()
  scrollToBottom()
}

// ---- 发送文本 ----
async function doSend(content) {
  sending.value = true
  pendingText.value = content
  scrollToBottom()
  try {
    const { data, error } = await supabase.from('messages').insert([{ sender: identity.value, content }]).select()
    if (error) throw error
    failedContent.value = ''
    if (data?.[0]) appendMessage(data[0])
    if (input.value.trim() === content) input.value = ''
  } catch {
    failedContent.value = content
    showToast('发送失败，请重试')
  } finally {
    pendingText.value = ''
    sending.value = false
  }
}

async function send() {
  const content = input.value.trim()
  if (!content || sending.value) return
  const now = Date.now()
  if (now - lastSentAt < 500) return
  lastSentAt = now
  activeTouch()
  await doSend(content)
}

function retry() {
  if (!failedContent.value || sending.value) return
  lastSentAt = Date.now()
  doSend(failedContent.value)
}

// ---- 发送图片（压缩后以 dataURL 存入 content；数据库 content 为 text 可存，但为流畅体验压缩到较小体积） ----
async function chooseImage() {
  if (sending.value) return
  activeTouch()
  const files = await pickImages(1)
  if (!files.length) return
  sending.value = true
  showToast({ message: '发送中...', duration: 0, forbidClick: true })
  try {
    // 聊天图片用更小的尺寸/质量，保证秒传与流畅显示
    const dataUrl = await compressImage(files[0], 720, 0.7)
    const { data, error } = await supabase
      .from('messages')
      .insert([{ sender: identity.value, content: dataUrl }])
      .select()
    if (error) throw error
    if (data && data[0]) appendMessage(data[0])
    showToast('图片已发送')
  } catch (e) {
    console.error('图片发送失败', e)
    showToast('图片发送失败，请重试')
  } finally {
    sending.value = false
    showToast.clear && showToast.clear()
  }
}

// ---- 更换聊天壁纸 ----
async function changeWallpaper() {
  const files = await pickImages(1)
  if (!files.length) return
  try {
    const dataUrl = await compressImage(files[0], 1280, 0.8)
    chatBg.value = dataUrl
    localStorage.setItem('custom_chat_bg', dataUrl)
    showToast('聊天背景已更新')
  } catch (e) {
    showToast('背景设置失败')
  }
}

// ---- 长按删除消息 ----
function handleTouchStart(msg) {
  longPressTimer = setTimeout(() => {
    vibrate(15)
    deletingMsgId = msg.id
    const preview = isImageContent(msg.content) ? '[图片]' : msg.content
    showDialog({
      title: '提示',
      message: `确定删除这条回忆吗？\n\n「${preview}」`,
      showCancelButton: true,
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    })
      .then(async () => {
        const { error } = await supabase.from('messages').delete().eq('id', deletingMsgId)
        if (error) {
          showToast('删除失败：' + error.message)
        } else {
          messages.value = messages.value.filter((m) => m.id !== deletingMsgId)
          saveToLocal()
          showToast('已删除')
        }
      })
      .catch(() => {})
  }, 500)
}

function handleTouchEnd() {
  clearTimeout(longPressTimer)
}

// ---- 长按顶栏：清空本地缓存（复刻 Linda1 调试入口） ----
function handleTopBarLongPress() {
  longPressTimer = setTimeout(() => {
    showDialog({
      title: '调试',
      message: '清空本地聊天缓存(也会清空壁纸)',
      showCancelButton: true,
    })
      .then(() => {
        localStorage.removeItem('chat_history_cache')
        localStorage.removeItem('custom_chat_bg')
        chatBg.value = ''
        messages.value = []
        isHistoryOver.value = false
        fetchNewMessages()
        showToast('已清空')
      })
      .catch(() => {})
  }, 600)
}

function previewImg(url) {
  if (url) showImagePreview([url])
}

// 活跃状态下消息变化即视为已读（供全局红点使用）
watch(
  () => messages.value.length,
  () => {
    if (props.active) emit('chat-read')
  }
)

watch(
  () => props.active,
  (v) => {
    if (v) {
      activeTouch()
      fetchNewMessages()
      rehydratePlaceholders()
      scrollToBottom()
    }
  }
)

onMounted(() => {
  const savedBg = localStorage.getItem('custom_chat_bg')
  if (savedBg) chatBg.value = savedBg
  loadFromLocal()
  activeTouch()
  fetchNewMessages()
  rehydratePlaceholders()
  startPolling()
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', onViewportResize)
  }
  channel = supabase
    .channel('messages_realtime')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, handleInsert)
    .subscribe()
})

onUnmounted(() => {
  stopPolling()
  if (window.visualViewport) {
    window.visualViewport.removeEventListener('resize', onViewportResize)
  }
  if (channel) supabase.removeChannel(channel)
})
</script>

<template>
  <div class="chat-room" :class="themeClass" :style="backgroundStyle" @click="activeTouch">
    <!-- 顶栏（iOS 导航栏风格：左上返回列表，中间联系人，右侧胶囊切身份） -->
    <div class="top-bar" @touchstart="handleTopBarLongPress" @touchend="handleTouchEnd" @contextmenu.prevent>
      <button class="top-back" @click.stop="emit('leave')" aria-label="返回朋友圈">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
          <path d="m15 5-7 7 7 7"></path>
        </svg>
        <span>朋友圈</span>
      </button>
      <div class="top-center">
        <img class="top-avatar" :src="identityProfiles[identity]?.img" alt="" />
        <div class="top-text">
          <span class="top-title">秘密基地</span>
          <span class="top-subtitle">hank · linda · 小橘</span>
        </div>
      </div>
      <!-- 点击右上角胶囊切换身份 -->
      <div class="top-chip" @click.stop="emit('switch-role')">{{ messages.length }} 条心跳</div>
    </div>

    <!-- 消息列表 -->
    <div ref="listRef" class="chat-list" @scroll="onListScroll">
      <div class="loading-tip">
        <button v-if="messages.length && !isHistoryOver" class="glass-tag" :disabled="isLoadingHistory" @click="getMoreHistory(true)">
          <i v-if="isLoadingHistory" class="wait-ring"></i>{{ isLoadingHistory ? '加载中' : '查看更早消息' }}
        </button>
        <span v-else-if="isHistoryOver" class="glass-tag">已到最早消息</span>
      </div>

      <div
        v-for="item in messages"
        :key="item.id || item.create_time"
        class="message-row"
        :class="{ self: isSelf(item), pet: isPet(item) }"
        @touchstart="handleTouchStart(item)"
        @touchend="handleTouchEnd"
        @touchcancel="handleTouchEnd"
        @contextmenu.prevent
      >
        <img v-if="!isSelf(item)" class="avatar left-avatar" :src="isPet(item) ? '/hank-pet.gif' : identityProfiles[item.sender]?.img" alt="" />

        <div class="content-box">
          <span v-if="!isSelf(item)" class="nickname">{{ isPet(item) ? '小橘 · 小智' : nameOf(item.sender) }}</span>

          <img
            v-if="isImageContent(item.content)"
            class="img-bubble"
            :src="item.content"
            alt=""
            @click.stop="previewImg(item.content)"
          />
          <div v-else class="bubble text-bubble" :class="isSelf(item) ? 'right-bubble' : 'left-bubble'">
            <span class="bubble-text">{{ isPet(item) ? item.content.replace(petTag, '') : item.content }}</span>
            <span class="bubble-time">{{ item.time }}</span>
          </div>
        </div>

        <img v-if="isSelf(item)" class="avatar right-avatar" :src="identityProfiles[item.sender]?.img" alt="" />
      </div>

      <div v-if="pendingText" class="message-row self pending" role="status" aria-label="正在发送">
        <i class="wait-ring"></i><div class="bubble right-bubble">{{ pendingText }}</div>
        <img class="avatar right-avatar" :src="identityProfiles[identity]?.img" alt="" />
      </div>
      <div class="bottom-spacer"></div>
    </div>

    <button v-if="awayFromBottom" class="jump" @click="scrollToBottom">{{ unseen ? unseen + ' 条新消息' : '回到最新' }} ↓</button>
    <!-- 发送失败重试条 -->
    <div v-if="failedContent" class="retry-bar">
      <span class="retry-text">「{{ failedContent }}」发送失败</span>
      <van-button size="small" type="warning" plain round @click="retry">重试</van-button>
    </div>

    <!-- 底部输入栏（iMessage 工具栏） -->
    <div class="footer im-footer">
      <div class="round-icon-btn" @click="changeWallpaper" aria-label="更换背景">
        <svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="9"></circle>
          <path d="M3.5 9.5 9 4.8c1.2-.9 3-.6 3.6.7l.4.9"></path>
          <circle cx="17.5" cy="6.5" r="1.6"></circle>
        </svg>
      </div>
      <div class="round-icon-btn" @click="chooseImage" aria-label="发送照片">
        <svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="4" width="18" height="16" rx="3"></rect>
          <circle cx="8.5" cy="9.5" r="1.5"></circle>
          <path d="m3.5 17 5-5 3.5 3.5 2-2 6.5 6"></path>
        </svg>
      </div>

      <input
        v-model="input"
        class="input-box"
        placeholder="发消息…"
        maxlength="500"
        enterkeyhint="send"
        @keyup.enter="send"
        @focus="activeTouch"
      />

      <div
        class="send-btn"
        :class="{ 'btn-active': input.length > 0 && !sending }"
        :style="{ opacity: sending ? 0.6 : 1 }"
        aria-label="发送"
        @click="send"
      >
        <svg class="send-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 19V5"></path>
          <path d="m6 11 6-6 6 6"></path>
        </svg>
      </div>
    </div>
  </div>
</template>

<style scoped>
.chat-room {
  flex: 1;
  display: flex;
  flex-direction: column;
  position: relative;
  background-size: cover;
  background-position: center;
  overflow: hidden;
  /* 聊天页为沉浸式：Dock 已收起，输入栏直接贴底（安全区由 .footer 自行处理） */
  box-sizing: border-box;
}
.chat-room > * { position: relative; z-index: 1; }
.chat-room.theme-female {
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Helvetica Neue", "Microsoft YaHei", sans-serif;
  color: #1c1c1e;
}

/* 顶栏（iOS 导航栏） */
.top-bar {
  position: relative;
  z-index: 2;
  padding: max(10px, env(safe-area-inset-top)) 14px 10px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-shrink: 0;
  user-select: none;
  background: rgba(250, 250, 250, 0.92);
  border-bottom: 0.5px solid rgba(60, 60, 67, 0.18);
}
/* iOS 左上角返回：Chevron + 目标页名，44pt 热区 */
.top-back {
  display: flex;
  align-items: center;
  gap: 1px;
  padding: 8px 8px 8px 0;
  margin: 0;
  background: none;
  border: 0;
  color: #2f9fe9;
  font-size: 16px;
  font-weight: 500;
  font-family: inherit;
  cursor: pointer;
  flex-shrink: 0;
  -webkit-tap-highlight-color: transparent;
}
.top-back svg { width: 21px; height: 21px; display: block; }
.top-back:active { opacity: 0.55; }
.top-avatar { width: 32px; height: 32px; border-radius: 50%; object-fit: cover; border: 1px solid rgba(0, 0, 0, 0.06); flex-shrink: 0; }
.top-center {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 7px;
  pointer-events: none;
}
.top-text { display: flex; flex-direction: column; align-items: center; gap: 2px; }
.top-title { display: block; font-size: 17px; font-weight: 600; letter-spacing: -0.01em; color: #1c1c1e; }
.top-subtitle { display: block; font-size: 11px; color: #8e8e93; }
.top-chip {
  margin-left: auto;
  padding: 6px 12px;
  border-radius: 999px;
  font-size: 12px;
  cursor: pointer;
  background: linear-gradient(160deg, #5cc4fa, #2f9fe9);
  color: #fff;
  border: none;
  flex-shrink: 0;
}

/* 消息列表 */
.chat-list {
  flex: 1;
  padding: 8px 14px 16px;
  overflow-y: auto;
  overflow-anchor: none;
  -webkit-overflow-scrolling: touch;
  width: 100%;
  position: relative;
  z-index: 1;
  scrollbar-width: none;
  -ms-overflow-style: none;
}
.chat-list::-webkit-scrollbar { width: 0; height: 0; display: none; }
.loading-tip { text-align: center; margin-bottom: 15px; }
.glass-tag {
  font-size: 12px;
  background: rgba(0, 0, 0, 0.3);
  color: #fff;
  padding: 6px 16px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.2);
}

.message-row { display: flex; margin-bottom: 14px; width: 100%; align-items: flex-end; }
.self { justify-content: flex-end; }
.avatar {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: 1.5px solid rgba(255, 255, 255, 0.85);
  box-shadow: 0 2px 6px rgba(8, 5, 19, 0.18);
  flex-shrink: 0;
  object-fit: cover;
  background: #fff;
}
.left-avatar { margin-right: 12px; }
.right-avatar { margin-left: 12px; }

.content-box { max-width: 72%; display: flex; flex-direction: column; user-select: none; -webkit-user-select: none; }
.self .content-box { align-items: flex-end; }
.nickname { font-size: 11px; margin-bottom: 5px; text-shadow: 0 1px 4px rgba(0, 0, 0, 0.5); margin-left: 4px; margin-right: 4px; color: rgba(255, 255, 255, 0.95); }

/* 左侧为伙伴，右侧为当前身份 */
.wait-ring { display:inline-block;width:15px;height:15px;border:2px solid #ffffff80;border-top-color:#fff;border-radius:50%;animation:turn .75s linear infinite;margin-right:8px;vertical-align:middle;flex-shrink:0 }
@keyframes turn { to { transform:rotate(360deg) } }
.pending .bubble { max-width:68%;opacity:.88 }
.pending .wait-ring { align-self:center;background:#23463444 }
.jump { position:absolute;bottom:calc(85px + env(safe-area-inset-bottom));right:14px;z-index:6;background:white;color:#146e43;border:0;border-radius:18px;padding:9px 15px;box-shadow:0 2px 10px #0002 }
.chat-list .message-row { align-items:flex-start }
.message-row:not(.self) .avatar { margin-top:20px }
.bubble::before { content:'';position:absolute;top:13px;width:9px;height:9px;background:inherit;transform:rotate(45deg) }
.left-bubble::before { left:-4px }
.right-bubble::before { right:-4px }
.bubble {
  padding: 10px 14px;
  font-size: 16px;
  font-weight: 500;
  word-break: break-word;
  line-height: 1.4;
  position: relative;
}
.bubble-text { display: block; white-space: pre-wrap; }
.bubble-time { display: block; margin-top: 6px; font-size: 10px; text-align: right; }
.left-bubble,.right-bubble { border-radius:9px;box-shadow:0 1px 3px #0001;color:#14221b }
.left-bubble { background:#fff }
.right-bubble { background:#95ec69 }
.left-bubble .bubble-time { color: rgba(28, 28, 30, 0.45); }
.right-bubble .bubble-time { color: rgba(8, 50, 77, 0.55); }

.img-bubble {
  max-width: 200px;
  max-height: 260px;
  display: block;
  border-radius: 16px;
  border: none;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.18);
  cursor: pointer;
}

.bottom-spacer { height: 20px; }

/* 重试条 */
.retry-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 16px;
  background: #fffbeb;
  border-top: 1px solid #fde68a;
  flex-shrink: 0;
  position: relative;
  z-index: 2;
}
.retry-text {
  flex: 1;
  font-size: 12px;
  color: #b45309;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 底部输入栏（iMessage 工具栏：半透明纯色，不模糊） */
.footer {
  display: flex;
  align-items: center;
  gap: 8px;
  /* 门禁 01：底部安全区不被 Home Bar 遮挡 */
  padding: 8px 12px max(16px, env(safe-area-inset-bottom));
  flex-shrink: 0;
  position: relative;
  z-index: 2;
}
.im-footer {
  background: rgba(250, 250, 250, 0.94);
  border-top: 0.5px solid rgba(60, 60, 67, 0.18);
}

.round-icon-btn {
  position: relative;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #8e8e93;
  flex-shrink: 0;
  cursor: pointer;
  transition: background-color 0.15s;
}
/* 门禁 03：视觉 36px，伪元素向外扩张到 44×44 触控热区；与相邻项 8px 间距刚好相接不重叠 */
.round-icon-btn::after { content: ""; position: absolute; inset: -4px; }
.round-icon-btn:active { background: rgba(0, 0, 0, 0.06); }
.icon-svg { width: 22px; height: 22px; display: block; }

.input-box {
  flex: 1;
  height: 36px;
  padding: 0 14px;
  font-size: 16px; /* 门禁 29：iOS 下小于 16px 会触发聚焦自动缩放 */
  border: 0.5px solid rgba(60, 60, 67, 0.29); /* 门禁 10：0.5px 精细边框 */
  outline: none;
  min-width: 0;
  background: #ffffff;
  border-radius: 18px;
  color: #1c1c1e;
}
.input-box::placeholder { color: #8e8e93; }

.send-btn {
  position: relative;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: #c7c7cc;
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  cursor: pointer;
  transition: background-color 0.2s ease-out, transform 0.1s;
}
.send-btn.btn-active { background: linear-gradient(160deg, #5cc4fa, #2f9fe9); }
.send-btn:active { transform: scale(0.9); }
/* 门禁 03：发送按钮同样扩张到 44×44 热区 */
.send-btn::after { content: ""; position: absolute; inset: -4px; }
.send-svg { width: 20px; height: 20px; display: block; }
.message-row.pet .left-avatar { image-rendering: pixelated; background: #101932; object-fit: contain; }
.message-row.pet .left-bubble { background: #fff; color: #172138; text-shadow: none; }
.message-row.pet .bubble-time { color: #526378; }
</style>
