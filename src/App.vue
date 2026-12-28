<script setup>
import { ref, computed, onMounted, onUnmounted, defineAsyncComponent, watch, nextTick } from 'vue'
import { showToast } from 'vant'
import { supabase } from './supabase'
import { identity, identityProfiles, identityNames } from './identity'
import { theme, setTheme } from './theme'
import { getShowBirthdayCake } from './utils/birthday'
import ChatRoom from './components/ChatRoom.vue'
import MomentCircle from './components/MomentCircle.vue'
import MinePage from './components/MinePage.vue'
import DiaryPage from './components/DiaryPage.vue'
import RecordList from './components/RecordList.vue'
import GachaBox from './components/GachaBox.vue'
import QuizGame from './components/QuizGame.vue'

// 情绪星云依赖 three.js（约 600KB），按需异步加载，避免拖慢首屏
const EmotionNebula = defineAsyncComponent(() => import('./components/EmotionNebula.vue'))

// ---- 生日蛋糕特效（各页面调用） ----
const showBirthdayCake = getShowBirthdayCake()

// ---- 全局状态 ----
const activeTab = ref(0) // 0 朋友圈 / 1 秘密基地 / 2 我的
const showHome = ref(false) // 不再默认显示入口首页，启动直接进朋友圈 Tab
const activePage = ref(null) // 子页：diary / record / gacha / quiz / nebula
const showSwitch = ref(false)
const chatUnread = ref(0)
let gachaTrigger = null

const themeClass = computed(() => (theme.value === 'male' ? 'theme-male' : 'theme-female'))

// ---- 身份切换（复刻 Linda1 switchRole：身份与主题联动，无需刷新） ----
function switchIdentity(action) {
  showSwitch.value = false
  if (!action || action.value === identity.value) return
  identity.value = action.value // 主题由 theme.js 的 watch 自动跟随
  showToast('身份切换成功')
}

function openSwitch() {
  showSwitch.value = true
}

// 秘密基地为沉浸式聊天页：左上返回即可回到朋友圈并唤回 Dock
function leaveChat() {
  activeTab.value = 0
}

// ---- 首页入口（复刻 Linda1 index.vue） ----
const homeEntries = [
  { label: '朋友圈', type: 'tab', value: 0 },
  { label: '秘密基地', type: 'tab', value: 1 },
  { label: '我的', type: 'tab', value: 2 },
  { label: '恋爱清单', type: 'page', value: 'record' },
  { label: '心情日历', type: 'page', value: 'diary' },
  { label: '心动盲盒', type: 'page', value: 'gacha' },
  { label: '情绪星云', type: 'page', value: 'nebula' },
]

function homeGo(entry) {
  showHome.value = false
  if (entry.type === 'tab') {
    activeTab.value = entry.value
  } else {
    activePage.value = entry.value
  }
}

function pickTheme(gender) {
  setTheme(gender)
}

// ---- 子页路由 ----
function openPage(name, trigger) {
  if (name === 'gacha') gachaTrigger = trigger
  activePage.value = name
}
function closePage() {
  const trigger = gachaTrigger
  gachaTrigger = null
  activePage.value = null
  if (trigger) nextTick(() => trigger.focus({ preventScroll: true }))
}

// ---- 全局未读轮询（复刻 Linda1 App.vue 的 30 秒红点检查） ----
const READ_KEY = 'chat_last_read'
let pollTimer = null

async function checkUnread() {
  if (document.hidden) return
  try {
    let lastRead = localStorage.getItem(READ_KEY)
    if (!lastRead) {
      lastRead = new Date().toISOString()
      localStorage.setItem(READ_KEY, lastRead)
    }
    const { count, error } = await supabase
      .from('messages')
      .select('id', { count: 'exact', head: true })
      .gt('created_at', lastRead)
    if (error) return
    chatUnread.value = activeTab.value === 1 ? 0 : Math.max(0, count || 0)
  } catch (e) {
    /* 静默失败 */
  }
}

// ChatRoom 活跃时同步已读水位
function onChatRead() {
  localStorage.setItem(READ_KEY, new Date().toISOString())
  chatUnread.value = 0
}

onMounted(() => {
  checkUnread()
  pollTimer = setInterval(checkUnread, 30000)
})

onUnmounted(() => {
  if (pollTimer) clearInterval(pollTimer)
})
</script>

<template>
  <div class="app-shell" :class="themeClass">
    <!-- 首页：主题选择 + 功能入口（复刻 Linda1 index.vue） -->
    <div v-if="showHome" class="home-overlay" :class="themeClass">
      <div class="orb orb-one"></div>
      <div class="orb orb-two"></div>
      <div class="hero">
        <span class="eyebrow">Exclusive Love Space</span>
        <span class="title">专属秘密基地</span>
        <span class="subtitle">选择你们今天想要的爱意语气</span>
      </div>

      <div class="mode-switch">
        <div class="mode-card" :class="{ active: theme === 'female' }" @click="pickTheme('female')">
          <span class="mode-title">linda · 女生</span>
          <span class="mode-desc">治愈系 · 云端呼吸</span>
        </div>
        <div class="mode-card" :class="{ active: theme === 'male' }" @click="pickTheme('male')">
          <span class="mode-title">hank · 男生</span>
          <span class="mode-desc">日落玻璃 · 苹果质感</span>
        </div>
      </div>

      <div class="entry-list">
        <div v-for="entry in homeEntries" :key="entry.label" class="entry-item" @click="homeGo(entry)">
          {{ entry.label }}
        </div>
      </div>
    </div>

    <!-- 三大主页面（复刻 Linda1 tabBar：朋友圈 / 秘密基地 / 我的） -->
    <template v-if="!showHome">
      <div class="app-content" :inert="activePage === 'gacha'">
        <MomentCircle v-show="activeTab === 0" :active="activeTab === 0" />
        <ChatRoom v-show="activeTab === 1" :active="activeTab === 1" @switch-role="openSwitch" @chat-read="onChatRead" @leave="leaveChat" />
        <MinePage v-show="activeTab === 2" :active="activeTab === 2" @open-page="openPage" @switch-role="openSwitch" />
      </div>

      <van-tabbar v-model="activeTab" class="app-tabbar" :class="{ 'dock-hidden': activeTab === 1 }" :inert="activePage === 'gacha' || activeTab === 1" :fixed="false" safe-area-inset-bottom>
        <van-tabbar-item>
          <template #icon>
            <svg class="tab-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="5" />
              <circle cx="8.5" cy="8.5" r="1.6" />
              <path d="M21 15l-5-5-9 9" />
            </svg>
          </template>
          朋友圈
        </van-tabbar-item>
        <van-tabbar-item :badge="chatUnread > 0 ? chatUnread : ''">
          <template #icon>
            <svg class="tab-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.5 0-2.9-.4-4.1-1L3 20l1-5.4A8.5 8.5 0 1 1 21 11.5z" />
            </svg>
          </template>
          秘密基地
        </van-tabbar-item>
        <van-tabbar-item>
          <template #icon>
            <svg class="tab-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5" />
            </svg>
          </template>
          我的
        </van-tabbar-item>
      </van-tabbar>
    </template>

    <!-- 子页：心情日历 / 恋爱清单 / 心动盲盒 / 默契挑战 / 情绪星云 -->
    <transition name="page-up">
      <DiaryPage v-if="activePage === 'diary'" @close="closePage" />
    </transition>
    <transition name="page-up">
      <RecordList v-if="activePage === 'record'" @close="closePage" />
    </transition>
    <transition name="page-up">
      <GachaBox v-if="activePage === 'gacha'" @close="closePage" />
    </transition>
    <transition name="page-up">
      <QuizGame v-if="activePage === 'quiz'" @close="closePage" />
    </transition>
    <transition name="page-up">
      <EmotionNebula v-if="activePage === 'nebula'" @close="closePage" />
    </transition>

    <!-- 身份切换弹窗（主题跟随身份联动） -->
    <van-action-sheet
      v-model:show="showSwitch"
      :actions="[
        { name: `${identityProfiles.user_a.avatar} 我是${identityNames.user_a}`, value: 'user_a' },
        { name: `${identityProfiles.user_b.avatar} 我是${identityNames.user_b}`, value: 'user_b' },
      ]"
      cancel-text="取消"
      @select="switchIdentity"
    />

    <!-- 生日蛋糕全屏特效 -->
    <div v-if="showBirthdayCake" class="birthday-cake-overlay" @click="showBirthdayCake = false">
      <div class="cake-container">
        <img class="birthday-photo" src="/female-bg.jpg" alt="" />
        <div class="cake-text">漂亮宝贝小瓷</div>
        <div class="cake-subtext">HloveL</div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.app-shell {
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  position: relative;
  background: #0f0f18;
}
.app-shell.theme-male {
  /* 日落实景背景 + 顶部轻/底部重的暗化渐变，保证白字与玻璃卡可读 */
  background:
    linear-gradient(180deg, rgba(8, 12, 28, 0.30) 0%, rgba(8, 12, 28, 0.46) 55%, rgba(8, 12, 28, 0.62) 100%),
    url('/sunset-bg.jpg') center / cover no-repeat;
}

/* ============ 首页（Linda1 index.vue 复刻） ============ */
.home-overlay {
  position: absolute;
  inset: 0;
  z-index: 30;
  padding: 32px 18px;
  overflow-y: auto;
  background: linear-gradient(180deg, #fffdf5 0%, #ffe9ef 100%);
}
.home-overlay.theme-male {
  background: transparent; /* 透出日落实景 */
}

.orb {
  position: absolute;
  border-radius: 50%;
  filter: blur(38px);
  opacity: 0.5;
  pointer-events: none;
}
.orb-one {
  width: 220px;
  height: 220px;
  top: -40px;
  right: -70px;
}
.orb-two {
  width: 240px;
  height: 240px;
  bottom: 120px;
  left: -100px;
}
.theme-female .orb-one {
  background: rgba(255, 183, 197, 0.55);
}
.theme-female .orb-two {
  background: rgba(255, 217, 61, 0.28);
}
.theme-male .orb-one {
  background: rgba(10, 132, 255, 0.16);
}
.theme-male .orb-two {
  background: rgba(120, 120, 128, 0.14);
}

.hero {
  position: relative;
  z-index: 2;
  margin-bottom: 18px;
}
.eyebrow {
  display: block;
  font-size: 11px;
  letter-spacing: 2px;
  opacity: 0.7;
  margin-bottom: 10px;
}
.title {
  display: block;
  font-size: 28px;
  font-weight: 800;
  margin-bottom: 8px;
}
.subtitle {
  display: block;
  font-size: 13px;
  line-height: 1.7;
  opacity: 0.82;
}

.mode-switch {
  position: relative;
  z-index: 2;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-bottom: 18px;
}
.mode-card {
  padding: 16px;
  border-radius: 22px;
  border: 1px solid transparent;
}
.theme-female .mode-card {
  background: rgba(255, 255, 255, 0.76);
}
.theme-male .mode-card {
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.18);
  border-radius: 16px;
}
.mode-card.active {
  border-color: currentColor;
}
.mode-title {
  display: block;
  font-size: 15px;
  font-weight: 800;
  margin-bottom: 6px;
}
.mode-desc {
  display: block;
  font-size: 12px;
  opacity: 0.72;
}

.entry-list {
  position: relative;
  z-index: 2;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.entry-item {
  padding: 18px;
  border-radius: 20px;
  font-size: 15px;
  font-weight: 700;
  text-align: center;
  cursor: pointer;
}
.theme-female .entry-item {
  background: rgba(255, 255, 255, 0.84);
}
.theme-male .entry-item {
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.18);
  border-radius: 16px;
}
.theme-male .entry-item:active {
  background: rgba(255, 255, 255, 0.24);
}

/* ============ 主内容区 ============ */
.app-content {
  flex: 1;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

/* 底部导航：iPadOS Dock 悬浮长轨
   绝对定位脱离 flex 布局、不占据一整行；左右留白与下方空隙透出当前页面内容 */
.app-tabbar {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: max(12px, env(safe-area-inset-bottom));
  z-index: 20;
  box-sizing: border-box;
  width: auto;
  margin: 0;
  height: 64px;
  padding: 0 8px;
  border-radius: 26px;
  align-items: center;
  overflow: hidden;
  background: rgba(250, 250, 250, 0.9);
  backdrop-filter: blur(24px) saturate(180%);
  -webkit-backdrop-filter: blur(24px) saturate(180%);
  border: 0.5px solid rgba(255, 255, 255, 0.7);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.6);
  /* 进入聊天页时 Dock 向下收起、淡出，输入栏直接贴底，避免出现两条横条夹一条背景的断层 */
  transition: transform 0.32s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.24s ease-out;
}
.app-tabbar.dock-hidden {
  transform: translateY(150%);
  opacity: 0;
  pointer-events: none;
}
.app-tabbar :deep(.van-tabbar-item) {
  color: #8e8e93;
  background: rgba(120, 120, 128, 0.08);
  border-radius: 18px;
  margin: 0 3px;
  height: 48px;
  transition: background 0.2s ease-out, color 0.2s ease-out;
}
.app-tabbar :deep(.van-tabbar-item--active) {
  color: #2f9fe9;
  background: rgba(47, 159, 233, 0.16);
}
.tab-icon {
  font-size: 20px;
  line-height: 1;
}
.tab-icon-svg {
  width: 24px;
  height: 24px;
  display: block;
  transition: transform 0.18s cubic-bezier(0.23, 1, 0.32, 1);
}
:deep(.van-tabbar-item--active) .tab-icon-svg {
  transform: scale(1.12);
}

/* 生日蛋糕全屏特效 */
.birthday-cake-overlay {
  position: fixed;
  inset: 0;
  z-index: 100000;
  display: flex;
  justify-content: center;
  align-items: center;
  background: rgba(0, 0, 0, 0.45);
  animation: cakeFadeIn 0.3s ease-out;
}
@keyframes cakeFadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}
.cake-container {
  text-align: center;
  animation: cakePop 0.5s cubic-bezier(0.18, 0.89, 0.32, 1.28) both;
}
@keyframes cakePop {
  from { transform: scale(0.3) translateY(40px); opacity: 0; }
  to { transform: scale(1) translateY(0); opacity: 1; }
}
.birthday-photo {
  width: 280px;
  height: 280px;
  object-fit: cover;
  border-radius: 24px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
  margin-bottom: 24px;
  animation: photoFlash 0.6s ease-out;
}
@keyframes photoFlash {
  0% { transform: scale(0.5); opacity: 0; filter: brightness(2); }
  60% { transform: scale(1.05); opacity: 1; filter: brightness(1.1); }
  100% { transform: scale(1); filter: brightness(1); }
}
.cake-text {
  display: block;
  font-size: 28px;
  font-weight: 800;
  color: #ffd93d;
  text-shadow: 0 2px 12px rgba(255, 217, 61, 0.5);
  margin-bottom: 8px;
}
.cake-subtext {
  display: block;
  font-size: 18px;
  color: #fff;
  opacity: 0.95;
}

/* ============ 子页上滑过渡 ============ */
.page-up-enter-active,
.page-up-leave-active {
  transition: transform 0.28s ease, opacity 0.28s ease;
}
.page-up-enter-from,
.page-up-leave-to {
  transform: translateY(100%);
  opacity: 0.6;
}

@media (prefers-reduced-motion: reduce) {
  .app-tabbar,
  .page-up-enter-active,
  .page-up-leave-active {
    transition: opacity 140ms ease-out;
  }
  .app-tabbar.dock-hidden,
  .page-up-enter-from,
  .page-up-leave-to {
    transform: none;
  }
  .app-tabbar :deep(.van-tabbar-item--active) .tab-icon-svg { transform: none; }
  .cake-container, .birthday-photo { animation: cakeFadeIn 140ms ease-out; }
}
</style>
