<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { showToast, showDialog, showImagePreview } from 'vant'
import { supabase } from '../supabase'
import { identity, identityProfiles, displayName, nameOf } from '../identity'
import { getTimestamp, formatMomentTime } from '../utils/time'
import { pickAndCompress } from '../utils/image'
import { triggerBirthdayEffect } from '../utils/birthday'

const props = defineProps({
  active: { type: Boolean, default: true },
})

// ---- 音效：Web Audio API 合成 ----
let audioCtx = null
function playClickSound() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)()
    if (audioCtx.state === 'suspended') audioCtx.resume()
    const osc = audioCtx.createOscillator()
    const gain = audioCtx.createGain()
    osc.connect(gain)
    gain.connect(audioCtx.destination)
    osc.type = 'sine'
    osc.frequency.setValueAtTime(880, audioCtx.currentTime)
    gain.gain.setValueAtTime(0.08, audioCtx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.1)
    osc.start()
    osc.stop(audioCtx.currentTime + 0.1)
  } catch (e) { /* 静默 */ }
}

const cloudList = ref([])
const showPublishModal = ref(false)
const newContent = ref('')
const tempImages = ref([])
const activeMenuId = ref(null)
const pollTimer = ref(null)
const isPosting = ref(false)
const tableMissing = ref(false)
const likeDebounce = {}
// 评论弹窗状态
const showCommentModal = ref(false)
const commentTarget = ref(null)
const commentText = ref('')

// 男女统一使用同一套治愈系朋友圈样式，仅身份头像与昵称按账号区分
const themeClass = computed(() => 'theme-female')
const myName = computed(() => displayName.value)
const myAvatar = computed(() => identityProfiles[identity.value].img)

// 内置示例动态
const staticList = [
  {
    userName: 'linda',
    userAvatar: '/static/photo1.jpg',
    content: 'hello,小瓷，很高兴见到你',
    image: '/static/hello-xiaoci.jpg',
    create_time: new Date('2025/11/25 10:00:00').getTime(),
  },
]

const displayList = computed(() => {
  const allItems = [...cloudList.value, ...staticList.map((item) => normalizeMoment(item))]
  return allItems.sort((a, b) => b.create_time - a.create_time)
})

// ---- 数据归一化（复刻 Linda1 normalizeMoment） ----
function normalizeMoment(item = {}) {
  let safeTs = Date.now()
  const rawTs = item.create_time || item.created_at
  if (rawTs) {
    const num = Number(rawTs)
    if (!Number.isNaN(num)) {
      safeTs = num < 1e12 ? num * 1000 : num
    } else {
      const parsed = Date.parse(String(rawTs).replace(/-/g, '/'))
      if (!Number.isNaN(parsed)) safeTs = parsed
    }
  }
  const sender = item.sender || (item.userName === 'hank' ? 'user_b' : item.userName === 'linda' ? 'user_a' : undefined)
  return {
    ...item,
    _id: item._id || item.id,
    sender,
    userName: item.userName || item.nickname || nameOf(item.sender),
    userAvatar: item.userAvatar || item.avatar || (item.sender ? identityProfiles[item.sender]?.img : undefined),
    likes: Array.isArray(item.likes) ? item.likes : [],
    comments: Array.isArray(item.comments) ? item.comments : [],
    images: Array.isArray(item.images) ? item.images.filter(Boolean) : [],
    create_time: safeTs,
    time: formatMomentTime(safeTs),
  }
}

// ---- 本地缓存 ----
const LAST_SYNC_KEY = 'moments_last_sync'
let lastSyncTime = 0

function saveToLocal() {
  try {
    localStorage.setItem('moments_cache', JSON.stringify(cloudList.value.slice(0, 200)))
    localStorage.setItem(LAST_SYNC_KEY, String(lastSyncTime))
  } catch (e) {
    console.warn('save cache failed', e)
  }
}
function loadFromLocal() {
  try {
    const local = JSON.parse(localStorage.getItem('moments_cache') || '[]')
    if (Array.isArray(local) && local.length > 0) {
      cloudList.value = local.map(normalizeMoment).sort((a, b) => b.create_time - a.create_time)
    }
    lastSyncTime = Number(localStorage.getItem(LAST_SYNC_KEY) || 0)
  } catch (e) {
    /* 忽略损坏缓存 */
  }
}

// ---- 云端拉取（增量：首次全量，后续只拉新增） ----
async function getCloudMoments() {
  try {
    let query = supabase.from('moments').select('*').order('create_time', { ascending: false })
    if (lastSyncTime > 0) {
      query = query.gt('create_time', lastSyncTime)
    } else {
      query = query.limit(200)
    }
    const { data, error } = await query
    if (error) {
      if (error.code === '42P01' || error.message?.includes('42P01') || error.details?.includes('missing')) {
        tableMissing.value = true
      }
      return
    }
    tableMissing.value = false
    const newFetchedList = data || []
    if (newFetchedList.length > 0) {
      const merged = new Map()
      ;[...cloudList.value, ...newFetchedList].forEach((item) => {
        const key = item._id || item.id || `${item.sender || ''}_${item.create_time || ''}`
        merged.set(key, normalizeMoment(item))
      })
      cloudList.value = Array.from(merged.values()).sort((a, b) => b.create_time - a.create_time)
      const maxTs = Math.max(...newFetchedList.map((i) => i.create_time || 0))
      if (maxTs > lastSyncTime) lastSyncTime = maxTs
      saveToLocal()
    }
  } catch (e) {
    console.error('getCloudMoments error', e)
  }
}

function startPolling() {
  stopPolling()
  pollTimer.value = setInterval(() => {
    if (props.active) getCloudMoments()
  }, 60000)
}
function stopPolling() {
  if (pollTimer.value) {
    clearInterval(pollTimer.value)
    pollTimer.value = null
  }
}

// ---- 交互菜单 ----
function toggleMenu(id) {
  activeMenuId.value = activeMenuId.value === id ? null : id
}
function closeMenu() {
  activeMenuId.value = null
}
function isLiked(likes) {
  if (!likes) return false
  return likes.includes(myName.value)
}
function findCloudItem(id) {
  if (!id) return { item: null, index: -1 }
  const index = cloudList.value.findIndex((i) => i._id === id)
  return { item: index > -1 ? cloudList.value[index] : null, index }
}

// ---- 点赞（500ms 防抖 + 乐观更新 + 失败回滚） ----
async function toggleLike(item) {
  playClickSound()
  if (!item || !item._id) return
  const key = `like_${item._id}`
  if (likeDebounce[key]) return
  likeDebounce[key] = true
  setTimeout(() => {
    likeDebounce[key] = false
  }, 500)

  const { item: target, index } = findCloudItem(item._id)
  if (!target) {
    likeDebounce[key] = false
    return
  }
  const prevLikes = Array.isArray(target.likes) ? target.likes.slice() : []
  const name = myName.value

  try {
    if (!Array.isArray(target.likes)) target.likes = []
    const liked = target.likes.includes(name)
    if (liked) {
      const idx = target.likes.indexOf(name)
      if (idx > -1) target.likes.splice(idx, 1)
    } else {
      target.likes.push(name)
    }
    activeMenuId.value = null
    if (index > -1) cloudList.value.splice(index, 1, normalizeMoment(target))
    saveToLocal()

    const { error } = await supabase.from('moments').update({ likes: target.likes }).eq('id', item._id)
    if (error) throw error
  } catch (e) {
    if (index > -1) {
      target.likes = prevLikes
      cloudList.value.splice(index, 1, normalizeMoment(target))
      saveToLocal()
    }
    showToast('点赞失败')
  } finally {
    likeDebounce[key] = false
  }
}

// ---- 评论 ----
function showCommentInput(item) {
  if (!item || !item._id) return
  activeMenuId.value = null
  commentTarget.value = item
  commentText.value = ''
  showCommentModal.value = true
}

async function submitComment() {
  playClickSound()
  const content = commentText.value.trim()
  if (!content || !commentTarget.value) return
  showToast({ message: '提交中', duration: 0, forbidClick: true })
  const { item: target, index } = findCloudItem(commentTarget.value._id)
  if (!target) {
    showToast.clear && showToast.clear()
    return
  }
  const newComment = { nickname: myName.value, content }
  if (!target.comments) target.comments = []
  target.comments.push(newComment)
  if (index > -1) cloudList.value.splice(index, 1, normalizeMoment(target))
  saveToLocal()

  try {
    const { error } = await supabase.from('moments').update({ comments: target.comments }).eq('id', target._id)
    if (error) throw error
    showToast.clear && showToast.clear()
    showCommentModal.value = false
    commentText.value = ''
  } catch (e) {
    showToast.clear && showToast.clear()
    if (index > -1) {
      target.comments.pop()
      cloudList.value.splice(index, 1, normalizeMoment(target))
      saveToLocal()
    }
    showToast('评论失败')
  }
}

// 长按评论 → 删除
let commentPressTimer = null
function onCommentPressStart(item, comment) {
  commentPressTimer = setTimeout(() => onLongPressComment(item, comment), 500)
}
function onCommentPressEnd() {
  clearTimeout(commentPressTimer)
}
function onLongPressComment(item, commentToDelete) {
  const { item: target, index } = findCloudItem(item._id)
  if (!target) return
  showDialog({
    title: '提示',
    message: '确认删除这条评论？',
    showCancelButton: true,
  }).then(async () => {
    const newComments = (target.comments || []).filter((c) => c !== commentToDelete)
    target.comments = newComments
    if (index > -1) cloudList.value.splice(index, 1, normalizeMoment(target))
    saveToLocal()
    try {
      await supabase.from('moments').update({ comments: newComments }).eq('id', item._id)
      showToast('已删除')
    } catch (e) {
      /* 静默 */
    }
  }).catch(() => {})
}

// ---- 发布动态 ----
async function chooseImages() {
  const rest = 9 - tempImages.value.length
  if (rest <= 0) return
  const urls = await pickAndCompress(rest, 960, 0.7)
  tempImages.value = [...tempImages.value, ...urls]
}

async function submitPost() {
  if (isPosting.value) return
  if (!newContent.value.trim() && tempImages.value.length === 0) {
    showToast('请输入内容或图片')
    return
  }
  playClickSound()
  isPosting.value = true
  showToast({ message: '发布中...', duration: 0, forbidClick: true })
  try {
    const newPost = {
      content: newContent.value.trim(),
      images: tempImages.value,
      sender: identity.value,
      nickname: myName.value,
      avatar: myAvatar.value,
      create_time: Date.now(),
      likes: [],
      comments: [],
    }
    const { data, error } = await supabase.from('moments').insert([newPost]).select()
    if (error) throw error
    newPost._id = data && data[0] ? data[0].id : Date.now().toString()

    const normalized = normalizeMoment(newPost)
    cloudList.value = [normalized, ...cloudList.value].sort((a, b) => b.create_time - a.create_time)
    saveToLocal()

    showToast.clear && showToast.clear()
    showToast('发布成功')
    closeModal()
  } catch (e) {
    showToast.clear && showToast.clear()
    console.error('submitPost failed', e)
    showDialog({ title: '发布失败', message: '数据库异常：请先在 Supabase 执行 supabase-setup.sql 创建 moments 表', showCancelButton: false })
  } finally {
    isPosting.value = false
  }
}

function deleteCloudPost(id) {
  if (!id) return
  activeMenuId.value = null
  showDialog({
    title: '提示',
    message: '确认删除该动态？',
    showCancelButton: true,
  })
    .then(async () => {
      try {
        await supabase.from('moments').delete().eq('id', id)
        cloudList.value = cloudList.value.filter((i) => i._id !== id)
        saveToLocal()
        showToast('已删除')
      } catch (e) {
        /* 静默 */
      }
    })
    .catch(() => {})
}

function closeModal() {
  showPublishModal.value = false
  newContent.value = ''
  tempImages.value = []
}

function previewCloud(urls, idx) {
  showImagePreview({ images: urls, startPosition: idx, closeable: true })
}
function previewLocal(url) {
  showImagePreview({ images: [url], closeable: true })
}

watch(
  () => props.active,
  (v) => {
    if (v) getCloudMoments()
  }
)

onMounted(() => {
  loadFromLocal()
  getCloudMoments()
  startPolling()
  // 女生账号打开页面时触发蛋糕特效
  if (identity.value === 'user_a') {
    triggerBirthdayEffect()
  }
})

onUnmounted(() => {
  stopPolling()
})
</script>

<template>
  <div class="moment-page" :class="themeClass" @click="closeMenu">
    <!-- 整页毛玻璃层：背景之上统一蒙一层 iOS 液态玻璃，整体包裹、不分上下层 -->
    <div class="page-glass"></div>

    <!-- 头部（内联进玻璃层，不再独立卡片） -->
    <header class="moments-header">
      <div class="header-copy">
        <span class="eyebrow">Exclusive Love Space</span>
        <span class="title">朋友圈</span>
        <span class="subtitle">把每天的心动，都认真收进这一页</span>
      </div>
      <div class="header-user" @click.stop>
        <span class="header-name">{{ myName }}</span>
        <img class="header-avatar" :src="myAvatar" alt="" />
        <div class="publish-btn" @click.stop="showPublishModal = true">发动态</div>
      </div>
    </header>

    <!-- 统计条 -->
    <div class="summary-strip">
      <div class="summary-item">
        <span class="summary-value">{{ displayList.length }}</span>
        <span class="summary-label">动态</span>
      </div>
      <div class="summary-divider"></div>
      <div class="summary-item">
        <span class="summary-value">0</span>
        <span class="summary-label">置顶</span>
      </div>
      <div class="summary-divider"></div>
      <div class="summary-item">
        <span class="summary-value">{{ myName }}</span>
        <span class="summary-label">当前身份</span>
      </div>
    </div>

    <!-- 数据库未初始化提示 -->
    <div v-if="tableMissing" class="missing-tip">
      ⚠️ 朋友圈云端数据未就绪：请在 Supabase 控制台 SQL Editor 执行项目根目录的 supabase-setup.sql
    </div>

    <!-- 动态列表 -->
    <div class="moments-list scroll-area">
      <div
        v-for="(item, index) in displayList"
        :key="item._id || 'moment_' + index"
        class="moment-card"
        :style="{ '--i': index }"
      >
        <img class="item-avatar" :src="item.userAvatar" alt="" />
        <div class="moment-body">
          <div class="moment-head">
            <span class="item-name">{{ item.userName }}</span>
            <span class="item-time">{{ item.time }}</span>
          </div>
          <span class="item-text">{{ item.content }}</span>

          <img
            v-if="item.image"
            class="item-image-single"
            :src="item.image"
            alt=""
            @click.stop="previewLocal(item.image)"
          />

          <template v-if="item.images && item.images.length > 0">
            <img
              v-if="item.images.length === 1"
              class="item-image-single"
              :src="item.images[0]"
              alt=""
              @click.stop="previewCloud(item.images, 0)"
            />
            <div v-else class="img-grid">
              <img
                v-for="(img, idx) in item.images"
                :key="idx"
                :src="img"
                alt=""
                class="grid-img"
                @click.stop="previewCloud(item.images, idx)"
              />
            </div>
          </template>

          <div class="item-footer">
            <div v-if="(item.likes && item.likes.length > 0) || (item.comments && item.comments.length > 0)" class="interaction-box">
              <div v-if="item.likes && item.likes.length > 0" class="likes-row">
                <span class="like-icon">❤️</span>
                <span class="like-names">{{ item.likes.join('、') }}</span>
              </div>
              <div v-if="item.likes && item.likes.length > 0 && item.comments && item.comments.length > 0" class="line"></div>
              <div v-if="item.comments && item.comments.length > 0" class="comments-list">
                <div
                  v-for="(comment, cIdx) in item.comments"
                  :key="cIdx"
                  class="comment-row"
                  @touchstart="onCommentPressStart(item, comment)"
                  @touchend="onCommentPressEnd"
                  @contextmenu.prevent
                >
                  <span class="comment-user">{{ comment.nickname }}：</span>
                  <span class="comment-text">{{ comment.content }}</span>
                </div>
              </div>
            </div>

            <div v-if="item._id" class="action-area" @click.stop>
              <div class="action-btn" @click="toggleMenu(item._id)">
                <span class="dots">...</span>
              </div>
              <div class="pop-menu" :class="{ show: activeMenuId === item._id }">
                <div class="menu-item" @click="toggleLike(item)">
                  <span class="menu-icon">{{ isLiked(item.likes) ? '❤️' : '🤍' }}</span>
                  <span>{{ isLiked(item.likes) ? '取消' : '点赞' }}</span>
                </div>
                <div class="menu-item" @click="showCommentInput(item)">
                  <span class="menu-icon">💬</span><span>评论</span>
                </div>
                <div class="menu-item delete-item" @click="deleteCloudPost(item._id)">
                  <span class="menu-icon">🗑️</span><span>删除</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 悬浮发布按钮（iOS 撰写图标） -->
    <div class="fab-btn" @click.stop="showPublishModal = true" aria-label="发布动态">
      <svg class="fab-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M4 20h4L19.5 8.5a2.5 2.5 0 0 0-3.5-3.5L4.5 16.5 4 20z"></path>
        <path d="M14.5 6.5l3 3"></path>
      </svg>
    </div>

    <!-- 发布弹窗 -->
    <div v-if="showPublishModal" class="modal-mask" @click.stop>
      <div class="modal-box">
        <span class="modal-title">发布动态</span>
        <textarea v-model="newContent" class="input-text" placeholder="说点只属于你们的话..." maxlength="500"></textarea>
        <div class="upload-area">
          <div v-for="(img, idx) in tempImages" :key="idx" class="img-wrap">
            <img :src="img" class="thumb" alt="" />
            <span class="thumb-close" @click="tempImages.splice(idx, 1)">×</span>
          </div>
          <div v-if="tempImages.length < 9" class="add-btn" @click="chooseImages">+</div>
        </div>
        <div class="modal-btns">
          <button class="btn cancel" @click="closeModal">取消</button>
          <button class="btn submit" :disabled="isPosting" @click.stop="submitPost">
            {{ isPosting ? '发布中...' : '发布' }}
          </button>
        </div>
      </div>
    </div>

    <!-- 评论弹窗 -->
    <van-dialog
      v-model:show="showCommentModal"
      title="评论"
      show-cancel-button
      @confirm="submitComment"
    >
      <div class="comment-input-wrap">
        <textarea v-model="commentText" class="comment-input" placeholder="说点什么..." maxlength="200" rows="3"></textarea>
      </div>
    </van-dialog>
  </div>
</template>

<style scoped>
.moment-page {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  position: relative;
  overflow: hidden;
  background: url('/female-bg.jpg') center / cover no-repeat;
}
/* 整页毛玻璃层：深色 tint 玻璃（iOS dark material），压暗亮背景保证白字可读 */
.page-glass {
  position: absolute;
  inset: 0;
  z-index: 0;
  background: rgba(20, 16, 32, 0.46);
  backdrop-filter: blur(28px) saturate(150%);
  -webkit-backdrop-filter: blur(28px) saturate(150%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
}
/* 顶部额外深色渐变：只压暗标题区，保证大标题可读，下方卡片保持通透 */
.moment-page::before {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 200px;
  z-index: 1;
  background: linear-gradient(180deg, rgba(10, 8, 20, 0.55) 0%, rgba(10, 8, 20, 0.18) 70%, transparent 100%);
  pointer-events: none;
}
.moment-page > *:not(.page-glass):not(.modal-mask):not(.fab-btn) {
  position: relative;
  z-index: 2;
}

@keyframes heroRise {
  from { opacity: 0; transform: translateY(14px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes cardIn {
  from { opacity: 0; transform: translateY(18px) scale(0.98); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes scanSweep {
  0% { transform: translateX(-120%); opacity: 0; }
  30% { opacity: 1; }
  60% { opacity: 0.5; }
  100% { transform: translateX(120%); opacity: 0; }
}

.moment-card {
  animation: cardIn 0.4s cubic-bezier(0.23, 1, 0.32, 1) both;
  /* 逐张错落入场，封顶 8 张避免长列表尾部空等 */
  animation-delay: calc(min(var(--i, 0), 8) * 40ms);
}

/* 头部：内联进整页玻璃层，iOS 大标题风，无独立卡片边框 */
.moments-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 16px;
  padding: 22px 20px 16px;
  flex-shrink: 0;
  animation: heroRise 0.5s cubic-bezier(0.23, 1, 0.32, 1) both;
}
.header-copy { color: #fff; max-width: 62%; }
.eyebrow { display: block; font-size: 11px; letter-spacing: 2px; color: rgba(255, 255, 255, 0.72); margin-bottom: 8px; text-transform: uppercase; }
.title { display: block; font-size: 32px; font-weight: 800; line-height: 1.05; margin-bottom: 8px; color: #fff; letter-spacing: -0.02em; text-shadow: 0 2px 8px rgba(0, 0, 0, 0.25); }
.subtitle { display: block; font-size: 13px; line-height: 1.6; color: rgba(255, 255, 255, 0.9); text-shadow: 0 1px 4px rgba(0, 0, 0, 0.2); }
.header-user {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}
.header-name { color: #fff; font-size: 13px; font-weight: 700; }
.header-avatar {
  width: 64px;
  height: 64px;
  border-radius: 20px;
  border: 2px solid rgba(255, 255, 255, 0.85);
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.18);
  object-fit: cover;
}
.publish-btn {
  padding: 7px 16px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  color: #fff;
  background: linear-gradient(160deg, #5cc4fa 0%, #2f9fe9 100%);
  border: 1px solid rgba(255, 255, 255, 0.5);
  cursor: pointer;
  box-shadow: 0 6px 14px rgba(47, 159, 233, 0.32);
}
.publish-btn:active { transform: scale(0.96); }

.summary-strip {
  margin: 0 20px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 4px;
  border-top: 0.5px solid rgba(255, 255, 255, 0.18);
  border-bottom: 0.5px solid rgba(255, 255, 255, 0.18);
  animation: heroRise 0.5s cubic-bezier(0.23, 1, 0.32, 1) 0.06s both;
  flex-shrink: 0;
}
.summary-item { flex: 1; text-align: center; }
.summary-value { display: block; font-size: 18px; font-weight: 800; color: #fff; text-shadow: 0 1px 4px rgba(0, 0, 0, 0.28); }
.summary-label { display: block; margin-top: 3px; font-size: 11px; color: rgba(255, 255, 255, 0.8); text-shadow: 0 1px 3px rgba(0, 0, 0, 0.25); }
.summary-divider { width: 1px; align-self: stretch; background: rgba(255, 255, 255, 0.18); }

/* 列表：卡片在整页玻璃层之上，用深色玻璃底拉开层次、保证白字清晰 */
.moments-list { padding: 4px 20px 106px; flex: 1; min-height: 0; }
.moment-card {
  display: flex;
  gap: 12px;
  padding: 16px;
  margin-bottom: 14px;
  border-radius: 24px;
  background: rgba(30, 24, 48, 0.32);
  backdrop-filter: blur(20px) saturate(150%);
  -webkit-backdrop-filter: blur(20px) saturate(150%);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.16);
  border: 1px solid rgba(255, 255, 255, 0.18);
}
.item-avatar {
  width: 46px;
  height: 46px;
  border-radius: 16px;
  flex-shrink: 0;
  border: 2px solid rgba(255, 255, 255, 0.9);
  box-shadow: 0 6px 14px rgba(0, 0, 0, 0.16);
  object-fit: cover;
}
.moment-body { flex: 1; min-width: 0; }
.moment-head { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; margin-bottom: 8px; }
.item-name { color: #fff; font-weight: 800; font-size: 16px; line-height: 1.4; text-shadow: 0 1px 4px rgba(0, 0, 0, 0.3); }
.item-time { font-size: 11px; color: rgba(255, 255, 255, 0.78); flex-shrink: 0; padding-top: 2px; text-shadow: 0 1px 3px rgba(0, 0, 0, 0.25); }

.item-text {
  font-size: 15px;
  line-height: 1.8;
  margin-bottom: 12px;
  display: block;
  word-wrap: break-word;
  word-break: break-all;
  white-space: pre-wrap;
  color: rgba(255, 255, 255, 0.97);
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.22);
}

.item-image-single { width: 100%; height: auto; border-radius: 18px; display: block; margin-bottom: 10px; box-shadow: 0 10px 20px rgba(0, 0, 0, 0.18); }
.img-grid { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; }
.grid-img { width: calc((100% - 16px) / 3); aspect-ratio: 1; object-fit: cover; border-radius: 14px; }
.item-footer { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; margin-top: 10px; position: relative; }

.action-area { position: relative; display: flex; align-items: center; margin-left: auto; }
.action-btn {
  background: rgba(255, 255, 255, 0.18);
  padding: 0 10px;
  border-radius: 999px;
  color: #fff;
  font-weight: 700;
  font-size: 15px;
  line-height: 24px;
  height: 24px;
  cursor: pointer;
}
.action-btn:active { background: rgba(255, 255, 255, 0.32); }
.dots { position: relative; top: -2px; }
.pop-menu {
  position: absolute;
  right: 40px;
  top: -2px;
  background: rgba(40, 30, 60, 0.94);
  backdrop-filter: blur(20px) saturate(160%);
  -webkit-backdrop-filter: blur(20px) saturate(160%);
  border-radius: 16px;
  display: flex;
  align-items: center;
  padding: 0 6px;
  width: 198px;
  overflow: hidden;
  opacity: 0;
  clip-path: inset(0 100% 0 0 round 16px);
  transition: clip-path 0.22s cubic-bezier(0.23, 1, 0.32, 1), opacity 0.16s ease-out;
  box-shadow: 0 14px 30px rgba(0, 0, 0, 0.3);
}
.pop-menu.show { clip-path: inset(0 0 0 0 round 16px); opacity: 1; }
.menu-item {
  flex: 1;
  text-align: center;
  color: #fff;
  font-size: 13px;
  height: 40px;
  line-height: 40px;
  display: flex;
  justify-content: center;
  align-items: center;
  position: relative;
  white-space: nowrap;
  cursor: pointer;
}
.menu-item:active { background: rgba(255, 255, 255, 0.12); border-radius: 12px; }
.menu-icon { margin-right: 4px; font-size: 14px; }
.delete-item { border-left: 1px solid rgba(255, 255, 255, 0.12); }

.interaction-box {
  background: rgba(20, 16, 32, 0.28);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  padding: 10px 12px;
  border-radius: 16px;
  margin-bottom: 10px;
  font-size: 14px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  flex: 1;
  min-width: 0;
}
.likes-row { color: #fff; font-weight: 700; font-size: 13px; margin-bottom: 6px; display: flex; align-items: center; flex-wrap: wrap; }
.like-icon { margin-right: 6px; font-size: 12px; }
.like-names { word-break: break-word; }
.line { border-top: 1px solid rgba(255, 255, 255, 0.18); margin: 6px 0 8px 0; }
.comment-row { display: flex; align-items: flex-start; margin-bottom: 6px; line-height: 1.6; }
.comment-row:active { background: rgba(255, 255, 255, 0.12); border-radius: 8px; }
.comment-user { flex-shrink: 0; font-weight: 700; margin-right: 2px; color: rgba(255, 255, 255, 0.92); }
.comment-text { flex: 1; word-wrap: break-word; word-break: break-all; white-space: pre-wrap; color: rgba(255, 255, 255, 0.96); }

/* 悬浮发布按钮（iOS 风格天蓝实心圆 + 撰写图标） */
.fab-btn {
  position: absolute;
  bottom: 88px;
  right: 18px;
  width: 56px;
  height: 56px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  background: linear-gradient(160deg, #5cc4fa 0%, #2f9fe9 100%);
  box-shadow: 0 10px 24px rgba(47, 159, 233, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.35);
  z-index: 5;
  cursor: pointer;
  transition: transform 0.18s cubic-bezier(0.23, 1, 0.32, 1);
}
.fab-btn:active { transform: scale(0.9); }
.fab-svg { width: 26px; height: 26px; display: block; }

/* 数据库未就绪提示 */
.missing-tip {
  margin: 0 16px 12px;
  padding: 10px 14px;
  border-radius: 12px;
  font-size: 12px;
  line-height: 1.6;
  background: rgba(255, 196, 87, 0.15);
  border: 1px solid rgba(255, 180, 84, 0.4);
  color: #b8860b;
}

/* 发布弹窗 */
.modal-mask {
  position: fixed;
  inset: 0;
  background: rgba(22, 14, 40, 0.48);
  z-index: 2000;
  display: flex;
  justify-content: center;
  align-items: flex-end;
  padding: 18px;
}
.modal-box { width: 100%; padding: 20px; backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); }
.theme-female .modal-box { background: rgba(255, 255, 255, 0.94); border-radius: 26px; box-shadow: 0 20px 45px rgba(24, 15, 48, 0.24); }
.modal-title { font-size: 18px; font-weight: 800; margin-bottom: 14px; display: block; text-align: center; }
.theme-female .modal-title { color: #2f2545; }
.input-text {
  width: 100%;
  height: 96px;
  font-size: 15px;
  margin-bottom: 14px;
  padding: 12px 14px;
  border: none;
  outline: none;
  font-family: inherit;
  resize: none;
}
.theme-female .input-text { border-radius: 18px; background: #f8f5ff; color: #2f2545; }
.upload-area { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 18px; }
.img-wrap { width: 68px; height: 68px; position: relative; }
.thumb { width: 100%; height: 100%; object-fit: cover; }
.theme-female .thumb { border-radius: 16px; }
.thumb-close {
  position: absolute;
  top: -6px;
  right: -6px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #ff4757;
  color: #fff;
  font-size: 12px;
  line-height: 18px;
  text-align: center;
  cursor: pointer;
}
.add-btn { width: 68px; height: 68px; font-size: 30px; display: flex; justify-content: center; align-items: center; cursor: pointer; }
.theme-female .add-btn { border-radius: 16px; border: 1px dashed rgba(123, 92, 221, 0.3); color: #7b5cdd; background: rgba(123, 92, 221, 0.06); }
.modal-btns { display: flex; gap: 12px; }
.btn { flex: 1; font-size: 15px; height: 42px; line-height: 42px; border-radius: 999px; border: none; cursor: pointer; }
.theme-female .cancel { background: #f2eff8; color: #483a6f; }
.theme-female .submit { background: linear-gradient(135deg, #ff8ab2 0%, #7b5cdd 100%); color: white; }

/* 评论输入 */
.comment-input-wrap { padding: 16px; }
.comment-input {
  width: 100%;
  border-radius: 12px;
  border: 1px solid #e5e0f0;
  background: #f8f5ff;
  padding: 10px 12px;
  font-size: 14px;
  font-family: inherit;
  outline: none;
  resize: none;
}

/* 无障碍：系统开启“减弱动态效果”时，仅保留淡入、关闭位移与扫光 */
@media (prefers-reduced-motion: reduce) {
  .moment-card,
  .moments-header,
  .summary-strip {
    animation: cardFade 0.3s ease-out both;
    animation-delay: 0s;
  }
  .pop-menu { transition: opacity 0.16s ease-out; }
}
@keyframes cardFade {
  from { opacity: 0; }
  to { opacity: 1; }
}
</style>
