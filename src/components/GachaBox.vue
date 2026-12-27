<script setup>
/*
 * 心动盲盒 · Stride One 风格重构
 * 参考：Stride One「3D bar turns, travels down the page and lands in the shop」
 *      + MotionSites Smoothie Slider（切换时整屏换色、大字、产品居中）
 *      + Vasari Shelf Hero（3D 转动展示封面）
 * 形式：暖沙色整屏、超大轮廓序号、顶部胶囊导航、竖排圆形控制、
 *      中央 3D 图片卡片旋转下落落进 shop 槽、左右滑像开盲盒一样切换。
 * 每个盲盒对应一张真实图片（联网取自 Unsplash，落在 public/static/gacha/）。
 */
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { vibrate } from '../utils/image'

const emit = defineEmits(['close'])

const categories = [
  { key: 'all', label: '全部' },
  { key: 'eat', label: '吃点什么' },
  { key: 'together', label: '腻在一起' },
  { key: 'little', label: '小惊喜' },
]

// 🎁 16 个盲盒，每个都有专属配图、英文名、主色与整屏底色
const prizePool = [
  { en: 'HOT POT', type: '🍽️ 今日吃什么', title: '三选一去吃', desc: '今晚三选一：火锅/烤肉/小吃摊，抽中者选。', img: '/static/gacha/hotpot.jpg', cat: 'eat', accent: '#b8402f', bg: '#d9a441' },
  { en: 'MILK TEA', type: '🥤 立刻投喂', title: '点一杯奶茶', desc: '现在给对方点一杯指定口味的奶茶或果茶。', img: '/static/gacha/milktea.jpg', cat: 'eat', accent: '#a76a3f', bg: '#dcae5c' },
  { en: 'SWEET', type: '🍰 甜品预约', title: '去吃小甜品', desc: '这周内找时间一起吃蛋糕/冰淇淋。', img: '/static/gacha/dessert.jpg', cat: 'eat', accent: '#d1758f', bg: '#e0b26a' },
  { en: 'STREET', type: '🍢 街边小吃', title: '买一份小吃', desc: '见面时主动买一份路边小吃给对方。', img: '/static/gacha/streetfood.jpg', cat: 'eat', accent: '#c2622f', bg: '#d8a24a' },
  { en: 'SNACKS', type: '🧺 零食补给', title: '补一袋零食', desc: '给对方买一小袋喜欢的零食或饮料。', img: '/static/gacha/snacks.jpg', cat: 'eat', accent: '#8b7b3c', bg: '#d5ab58' },
  { en: 'NIGHT WALK', type: '🌃 晚风散步', title: '走一段路', desc: '今晚一起散步 20 分钟，聊两件今天的事。', img: '/static/gacha/walk.jpg', cat: 'together', accent: '#5a6a86', bg: '#cfa45b' },
  { en: 'CALL ME', type: '📞 语音时光', title: '打 10 分钟电话', desc: '睡前打个 10 分钟语音，互道晚安。', img: '/static/gacha/call.jpg', cat: 'together', accent: '#6b5a86', bg: '#c99a63' },
  { en: 'LOVE NOTE', type: '💬 一句话', title: '说一句喜欢你', desc: '给对方发一句真诚的情话，不准敷衍。', img: '/static/gacha/loveletter.jpg', cat: 'little', accent: '#a15a5a', bg: '#d8a45f' },
  { en: 'LITTLE GIFT', type: '🎁 小礼物', title: '送个小物件', desc: '送一个 20 元内的小礼物（发夹/钥匙扣/小零食）。', img: '/static/gacha/gift.jpg', cat: 'little', accent: '#9a6b3f', bg: '#d7a955' },
  { en: 'OUR PHOTO', type: '📸 记录今天', title: '拍一张合照', desc: '今天拍一张合照或同款姿势照片留念。', img: '/static/gacha/phototogether.jpg', cat: 'together', accent: '#7a6a58', bg: '#d2a05c' },
  { en: 'HOLD HANDS', type: '🤝 小互动', title: '牵手 5 分钟', desc: '见面时十指紧扣走 5 分钟。', img: '/static/gacha/hands.jpg', cat: 'together', accent: '#b0695c', bg: '#d9a85d' },
  { en: 'BIG HUG', type: '🫂 拥抱充电', title: '抱一下 30 秒', desc: '见面时给对方一个 30 秒的拥抱。', img: '/static/gacha/hug.jpg', cat: 'together', accent: '#a86a72', bg: '#dbb06b' },
  { en: 'STICKY NOTE', type: '📝 小纸条', title: '写一张便签', desc: '写一句暖心话，拍照发给对方或当面给。', img: '/static/gacha/note.jpg', cat: 'little', accent: '#7d8a6a', bg: '#d3a95e' },
  { en: 'ONE SONG', type: '🎵 分享一首歌', title: '发一首歌', desc: '分享一首最近常听的歌，说一句为什么喜欢。', img: '/static/gacha/music.jpg', cat: 'little', accent: '#5c6c8a', bg: '#cba05f' },
  { en: 'SMALL FAVOR', type: '🧹 小帮忙', title: '做件小事', desc: '今天帮对方做一件小事（拿外卖/拎包/倒水）。', img: '/static/gacha/coffee.jpg', cat: 'little', accent: '#8b6a4a', bg: '#d6a75b' },
  { en: 'DATE NIGHT', type: '🌇 今日约会', title: '安排个小约会', desc: '这周内找个轻松地点见面或视频。', img: '/static/gacha/date.jpg', cat: 'together', accent: '#a0523f', bg: '#d7a24c' },
]

const cat = ref('all')
const currentIndex = ref(0)
const soundOn = ref(false)
const showResult = ref(false)
const result = ref({})
const resultNo = ref('01')
const isTraveling = ref(false)
const travelKey = ref(0)
const dragOffset = ref(0)
let dragging = false
let dragStartX = 0
let travelTimer = null

const visiblePool = computed(() => (cat.value === 'all' ? prizePool : prizePool.filter((p) => p.cat === cat.value)))
const current = computed(() => visiblePool.value[currentIndex.value] || prizePool[0])
const numberLabel = computed(() => String(currentIndex.value + 1).padStart(2, '0'))
const stageStyle = computed(() => ({ '--stage-bg': current.value.bg, '--accent': current.value.accent }))
const cardTransform = computed(() => ({
  transform: `translateX(${dragOffset.value}px) rotateY(${-14 + dragOffset.value / 6}deg) rotateX(6deg) rotateZ(-6deg)`,
}))

function haptic(ms) {
  if (soundOn.value) vibrate(ms)
}

// 切换：卡片旋转 + 沿页面下落，落进底部 shop 槽
function playTravel() {
  isTraveling.value = true
  travelKey.value++
  if (travelTimer) clearTimeout(travelTimer)
  travelTimer = setTimeout(() => { isTraveling.value = false }, 660)
}

function go(dir) {
  const pool = visiblePool.value
  if (isTraveling.value || pool.length < 2) return
  currentIndex.value = (currentIndex.value + dir + pool.length) % pool.length
  haptic(12)
  playTravel()
}

function setCat(key) {
  if (cat.value === key) return
  cat.value = key
  currentIndex.value = 0
  haptic(12)
  playTravel()
}

// 🎲 随机开盲盒：先让卡片转一圈落下，再翻出结果
function openBox() {
  if (isTraveling.value) return
  haptic(400)
  playTravel()
  if (travelTimer) clearTimeout(travelTimer)
  travelTimer = setTimeout(() => {
    const pool = visiblePool.value
    const picked = pool[Math.floor(Math.random() * pool.length)]
    result.value = picked
    resultNo.value = String(prizePool.indexOf(picked) + 1).padStart(2, '0')
    showResult.value = true
    isTraveling.value = false
    haptic(18)
  }, 620)
}

function closeResult() {
  showResult.value = false
}

// ---- 左右滑 / 拖拽（触屏与鼠标共用 pointer 事件） ----
function onPointerDown(e) {
  if (isTraveling.value || showResult.value) return
  dragging = true
  dragStartX = e.clientX
  try { e.currentTarget.setPointerCapture?.(e.pointerId) } catch (err) { /* 忽略 */ }
}
function onPointerMove(e) {
  if (!dragging) return
  dragOffset.value = Math.max(-130, Math.min(130, e.clientX - dragStartX))
}
function onPointerUp() {
  if (!dragging) return
  const d = dragOffset.value
  dragging = false
  dragOffset.value = 0
  if (Math.abs(d) > 55) go(d < 0 ? 1 : -1)
}

function onKeydown(e) {
  if (showResult.value) {
    if (e.key === 'Escape') closeResult()
    return
  }
  if (e.key === 'ArrowLeft') go(-1)
  else if (e.key === 'ArrowRight') go(1)
  else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openBox() }
  else if (e.key === 'Escape') emit('close')
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  if (travelTimer) clearTimeout(travelTimer)
})
</script>

<template>
  <div class="gacha-page" :style="stageStyle">
    <div class="grain" aria-hidden="true"></div>

    <div class="frame">
      <!-- 顶部：品牌 / 胶囊导航 / 音效与抽取 -->
      <header class="top-row">
        <div class="brand" @click="emit('close')" role="button" aria-label="返回">
          <span class="brand-dot">H</span>
          <span class="brand-name">HloveL</span>
        </div>
        <nav class="pills" aria-label="盲盒分类">
          <button
            v-for="c in categories"
            :key="c.key"
            class="pill"
            :class="{ on: cat === c.key }"
            @click="setCat(c.key)"
          >{{ c.label }}</button>
        </nav>
        <div class="top-actions">
          <button class="sound-btn" :class="{ on: soundOn }" @click="soundOn = !soundOn" :aria-label="soundOn ? '关闭震动' : '开启震动'">
            {{ soundOn ? 'ON' : 'OFF' }}
          </button>
          <button class="close-btn" @click="emit('close')" aria-label="退出心动盲盒">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
        </div>
      </header>

      <!-- 大标题 + 超大轮廓序号 -->
      <div class="hero-copy">
        <h1>REAL LOVE,<br />FIRST</h1>
        <p>一天一个小心愿 · 左右滑动挑选</p>
      </div>
      <div class="ghost-num" aria-hidden="true">{{ numberLabel }}</div>

      <!-- 中央 3D 卡片舞台 -->
      <div
        class="card-stage"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
      >
        <div :key="travelKey" class="card-travel" :class="{ landing: isTraveling }">
          <div class="card-3d" :style="cardTransform" @click="openBox" role="button" aria-label="开启今日惊喜">
            <img :src="current.img" :alt="current.title" draggable="false" />
            <div class="card-shine"></div>
            <span class="card-tag">{{ current.en }}</span>
            <span class="card-index">{{ numberLabel }}</span>
          </div>
          <div class="card-shadow"></div>
        </div>
      </div>

      <!-- 落点：卡片落进的小铺子 -->
      <div class="shop-slot" :class="{ receiving: isTraveling }">
        <span class="shop-line"></span>
        <span class="shop-label">THE LITTLE SHOP</span>
        <span class="shop-line"></span>
      </div>

      <!-- 当前盲盒信息 -->
      <div class="meta">
        <span class="meta-type">{{ current.type }}</span>
        <span class="meta-title">{{ current.title }}</span>
      </div>

      <!-- 右侧竖排控制 -->
      <div class="side-controls">
        <button class="round-ctrl" @click="go(-1)" aria-label="上一个盲盒">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7" /></svg>
        </button>
        <button class="round-ctrl center" @click="openBox" aria-label="开启盲盒">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v3M12 18v3M3 12h3M18 12h3" /><circle cx="12" cy="12" r="4" /></svg>
        </button>
        <button class="round-ctrl" @click="go(1)" aria-label="下一个盲盒">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 5 7 7-7 7" /></svg>
        </button>
        <span class="side-hint">LOVE, EAT, STAY<br />NOTHING TO RUSH</span>
      </div>

      <!-- 底部主按钮 -->
      <button class="draw-btn" @click="openBox">
        <span>开启今日惊喜</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
      </button>
    </div>

    <!-- 开奖：同风格大图结果层 -->
    <div v-if="showResult" class="result-overlay" :style="{ '--accent': result.accent }" @click="closeResult">
      <div class="result-card" @click.stop>
        <div class="result-img-wrap">
          <img :src="result.img" :alt="result.title" />
          <span class="result-num">{{ resultNo }}</span>
        </div>
        <div class="result-body">
          <span class="result-type">{{ result.type }}</span>
          <h2>{{ result.title }}</h2>
          <p>{{ result.desc }}</p>
          <button class="accept-btn" @click="closeResult">美滋滋地收下 🥰</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.gacha-page {
  position: fixed;
  inset: 0;
  z-index: 100;
  background: var(--stage-bg);
  color: #fdf6e8;
  overflow: hidden;
  transition: background-color 0.6s ease;
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Helvetica Neue", sans-serif;
  -webkit-font-smoothing: antialiased;
}
/* 纸张颗粒：不用模糊，保持背景清晰 */
.grain {
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0.22;
  background-image:
    radial-gradient(rgba(255, 255, 255, 0.5) 0.6px, transparent 0.7px),
    radial-gradient(rgba(60, 30, 0, 0.24) 0.6px, transparent 0.7px);
  background-size: 9px 9px, 13px 13px;
  background-position: 0 0, 5px 7px;
}
.frame {
  position: relative;
  max-width: 480px;
  height: 100%;
  margin: 0 auto;
  padding: max(14px, env(safe-area-inset-top)) 18px max(18px, env(safe-area-inset-bottom));
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
}

/* ---- 顶部 ---- */
.top-row { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
.brand { display: flex; align-items: center; gap: 7px; cursor: pointer; flex-shrink: 0; }
.brand-dot {
  width: 28px; height: 28px; border-radius: 50%;
  background: #1c1c1e; color: #fff;
  display: flex; align-items: center; justify-content: center;
  font-size: 13px; font-weight: 800; letter-spacing: -0.02em;
}
.brand-name { font-size: 13px; font-weight: 800; letter-spacing: 0.02em; color: #2b1c0e; }
.pills {
  display: flex; align-items: center; gap: 2px;
  margin: 0 auto;
  padding: 3px;
  border: 1px solid rgba(255, 255, 255, 0.55);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.16);
  overflow-x: auto;
  scrollbar-width: none;
}
.pills::-webkit-scrollbar { display: none; }
.pill {
  flex-shrink: 0;
  padding: 6px 9px;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: rgba(43, 28, 14, 0.72);
  font-size: 11px;
  font-weight: 600;
  font-family: inherit;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.2s, color 0.2s;
}
.pill.on { background: #1c1c1e; color: #fff; }
.top-actions { flex-shrink: 0; display: flex; align-items: center; gap: 6px; }
.close-btn {
  position: relative;
  width: 30px; height: 30px;
  border-radius: 50%;
  border: none;
  background: #1c1c1e;
  color: #fff;
  display: flex; align-items: center; justify-content: center;
  cursor: pointer;
  transition: transform 0.16s;
}
.close-btn::after { content: ""; position: absolute; inset: -7px; } /* 44pt 热区 */
.close-btn:active { transform: scale(0.88); }
.close-btn svg { width: 15px; height: 15px; }
.sound-btn {
  min-width: 44px; height: 30px;
  padding: 0 9px;
  border-radius: 999px;
  border: 1px solid rgba(43, 28, 14, 0.45);
  background: transparent;
  color: #2b1c0e;
  font-size: 10px; font-weight: 700; letter-spacing: 0.06em;
  font-family: inherit;
  cursor: pointer;
}
.sound-btn.on { background: #1c1c1e; color: #fff; border-color: #1c1c1e; }

/* ---- 大标题 / 轮廓序号 ---- */
.hero-copy { position: relative; z-index: 2; margin-top: 34px; flex-shrink: 0; }
.hero-copy h1 {
  margin: 0;
  font-size: clamp(30px, 9vw, 44px);
  line-height: 0.98;
  font-weight: 800;
  letter-spacing: -0.03em;
  color: #fdf6e8;
  text-shadow: 0 1px 12px rgba(80, 45, 0, 0.18);
}
.hero-copy p {
  margin: 12px 0 0;
  font-size: 11px;
  letter-spacing: 0.14em;
  color: rgba(43, 28, 14, 0.72);
  font-weight: 600;
}
.ghost-num {
  position: absolute;
  top: 19%;
  left: 50%;
  transform: translateX(-42%);
  z-index: 0;
  font-size: clamp(215px, 66vw, 300px);
  line-height: 1;
  font-weight: 800;
  letter-spacing: -0.06em;
  color: transparent;
  -webkit-text-stroke: 2px rgba(255, 255, 255, 0.86);
  pointer-events: none;
  user-select: none;
  white-space: nowrap;
}

/* ---- 3D 卡片舞台 ---- */
.card-stage {
  position: relative;
  z-index: 3;
  flex: 1;
  min-height: 260px;
  display: flex;
  align-items: center;
  justify-content: center;
  perspective: 1100px;
  touch-action: pan-y;
  cursor: grab;
}
.card-stage:active { cursor: grabbing; }
.card-travel {
  position: relative;
  transform-style: preserve-3d;
  animation: barTravel 0.66s cubic-bezier(0.22, 0.9, 0.24, 1) both;
}
@keyframes barTravel {
  0%   { transform: translateY(-170px) rotateZ(-28deg) rotateY(80deg) scale(0.86); opacity: 0; }
  55%  { transform: translateY(16px) rotateZ(6deg) rotateY(-6deg) scale(1.03); opacity: 1; }
  78%  { transform: translateY(-8px) rotateZ(-3deg) rotateY(-2deg) scale(0.99); }
  100% { transform: translateY(0) rotateZ(0) rotateY(0) scale(1); opacity: 1; }
}
.card-3d {
  position: relative;
  width: clamp(168px, 46vw, 210px);
  aspect-ratio: 3 / 4;
  border-radius: 16px;
  overflow: hidden;
  transform-style: preserve-3d;
  box-shadow: 0 26px 44px rgba(60, 32, 0, 0.34), 0 2px 6px rgba(0, 0, 0, 0.18);
  border: 3px solid rgba(255, 255, 255, 0.9);
  cursor: pointer;
  will-change: transform;
  transition: transform 0.18s ease-out;
}
.card-3d img { width: 100%; height: 100%; object-fit: cover; display: block; pointer-events: none; }
.card-shine {
  position: absolute; inset: 0;
  background: linear-gradient(115deg, rgba(255, 255, 255, 0.34) 0%, rgba(255, 255, 255, 0) 38%, rgba(0, 0, 0, 0.16) 100%);
  pointer-events: none;
}
.card-tag {
  position: absolute; left: 10px; bottom: 10px;
  padding: 5px 9px;
  border-radius: 999px;
  background: rgba(28, 28, 30, 0.72);
  color: #fff;
  font-size: 9px; font-weight: 800; letter-spacing: 0.1em;
}
.card-index {
  position: absolute; right: 10px; top: 8px;
  font-size: 12px; font-weight: 800; color: #fff;
  text-shadow: 0 1px 6px rgba(0, 0, 0, 0.6);
}
.card-shadow {
  position: absolute;
  left: 50%; bottom: -26px;
  transform: translateX(-50%);
  width: 70%; height: 18px;
  border-radius: 50%;
  background: rgba(50, 26, 0, 0.28);
  filter: blur(9px);
}

/* ---- 落点 shop 槽 ---- */
.shop-slot {
  position: relative;
  z-index: 2;
  display: flex; align-items: center; justify-content: center; gap: 10px;
  margin: 0 auto 8px;
  flex-shrink: 0;
  transition: transform 0.3s ease;
}
.shop-slot.receiving { transform: scale(1.08); }
.shop-line { width: 34px; height: 1px; background: rgba(43, 28, 14, 0.42); }
.shop-label { font-size: 9px; font-weight: 700; letter-spacing: 0.22em; color: rgba(43, 28, 14, 0.72); }

.meta { text-align: center; flex-shrink: 0; margin-bottom: 10px; z-index: 2; position: relative; }
.meta-type { display: block; font-size: 11px; letter-spacing: 0.1em; color: rgba(43, 28, 14, 0.78); font-weight: 700; }
.meta-title { display: block; margin-top: 3px; font-size: 19px; font-weight: 800; color: #2b1c0e; }

/* ---- 右侧竖排控制 ---- */
.side-controls {
  position: absolute;
  right: 14px;
  top: 44%;
  z-index: 4;
  display: flex; flex-direction: column; align-items: center; gap: 10px;
}
.round-ctrl {
  position: relative;
  width: 34px; height: 34px;
  border-radius: 50%;
  border: 1px solid rgba(43, 28, 14, 0.4);
  background: rgba(255, 255, 255, 0.2);
  color: #2b1c0e;
  display: flex; align-items: center; justify-content: center;
  cursor: pointer;
  transition: transform 0.16s, background 0.2s;
}
.round-ctrl::after { content: ""; position: absolute; inset: -5px; } /* 44pt 热区 */
.round-ctrl:active { transform: scale(0.9); }
.round-ctrl svg { width: 16px; height: 16px; }
.round-ctrl.center {
  width: 42px; height: 42px;
  background: #1c1c1e;
  color: #fff;
  border-color: #1c1c1e;
}
.round-ctrl.center svg { width: 19px; height: 19px; }
.side-hint {
  margin-top: 12px;
  writing-mode: vertical-rl;
  font-size: 8px;
  letter-spacing: 0.16em;
  line-height: 1.7;
  color: rgba(43, 28, 14, 0.7);
  font-weight: 700;
  text-align: center;
}

/* ---- 底部主按钮 ---- */
.draw-btn {
  flex-shrink: 0;
  width: 100%;
  height: 50px;
  border: none;
  border-radius: 999px;
  background: #1c1c1e;
  color: #fff;
  font-size: 15px;
  font-weight: 700;
  font-family: inherit;
  display: flex; align-items: center; justify-content: center; gap: 10px;
  cursor: pointer;
  transition: transform 0.16s cubic-bezier(0.23, 1, 0.32, 1), background 0.2s;
}
.draw-btn:active { transform: scale(0.97); }
.draw-btn svg { width: 18px; height: 18px; }

/* ---- 开奖结果 ---- */
.result-overlay {
  position: fixed;
  inset: 0;
  z-index: 200;
  background: rgba(35, 20, 6, 0.72);
  display: flex; align-items: center; justify-content: center;
  padding: 20px;
  animation: fadeIn 0.28s ease-out;
}
@keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
.result-card {
  width: min(340px, 100%);
  background: #f7ecd6;
  border-radius: 22px;
  overflow: hidden;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.38);
  animation: resultPop 0.42s cubic-bezier(0.18, 0.89, 0.32, 1.28) both;
}
@keyframes resultPop { from { transform: translateY(40px) scale(0.88); opacity: 0; } to { transform: none; opacity: 1; } }
.result-img-wrap { position: relative; height: 230px; overflow: hidden; }
.result-img-wrap img { width: 100%; height: 100%; object-fit: cover; display: block; }
.result-num {
  position: absolute; right: 14px; top: 10px;
  font-size: 42px; font-weight: 800; line-height: 1;
  color: transparent;
  -webkit-text-stroke: 1.5px rgba(255, 255, 255, 0.9);
}
.result-body { padding: 20px 22px 24px; text-align: center; }
.result-type { font-size: 11px; letter-spacing: 0.12em; font-weight: 800; color: var(--accent, #a0523f); }
.result-body h2 { margin: 8px 0 8px; font-size: 23px; font-weight: 800; color: #2b1c0e; }
.result-body p { margin: 0 0 18px; font-size: 13px; line-height: 1.7; color: #6b533a; }
.accept-btn {
  width: 100%; height: 46px;
  border: none; border-radius: 999px;
  background: #1c1c1e; color: #fff;
  font-size: 14px; font-weight: 700; font-family: inherit;
  cursor: pointer;
}
.accept-btn:active { transform: scale(0.97); }

/* 更窄的手机：压缩标题与卡片，保留全部功能 */
@media (max-width: 380px) {
  .hero-copy { margin-top: 22px; }
  .card-3d { width: 158px; }
  .side-controls { right: 8px; }
  .pill { padding: 6px 7px; font-size: 10px; }
}

/* 门禁：减弱动态时保留淡入，去掉位移与 3D 行程 */
@media (prefers-reduced-motion: reduce) {
  .card-travel { animation: fadeIn 0.3s ease-out both; }
  .gacha-page, .card-3d, .draw-btn, .round-ctrl { transition: none; }
  .result-card { animation: fadeIn 0.3s ease-out both; }
}
</style>
