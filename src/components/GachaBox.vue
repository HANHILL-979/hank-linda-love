<script setup>
import { ref, shallowRef, computed, nextTick, onBeforeUnmount, onMounted, watch } from 'vue'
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
const result = shallowRef(null)
const resultNo = computed(() => String(prizePool.indexOf(result.value) + 1).padStart(2, '0'))
const isDrawing = ref(false)
const direction = ref(1)
const dragOffset = ref(0)
const isDragging = ref(false)
const page = ref(null)
const cardTravel = ref(null)
const shopSlot = ref(null)
const resultDialog = ref(null)
let gesture = null
let cardFlight = null

const visiblePool = computed(() => (cat.value === 'all' ? prizePool : prizePool.filter((p) => p.cat === cat.value)))
const current = computed(() => visiblePool.value[currentIndex.value] || prizePool[0])
const numberLabel = computed(() => String(currentIndex.value + 1).padStart(2, '0'))
const stageStyle = computed(() => ({
  '--stage-bg': current.value.bg,
  '--accent': current.value.accent,
  '--preview-direction': direction.value,
}))
const cardTransform = computed(() => ({
  '--drag-x': dragOffset.value + 'px',
  '--drag-tilt': dragOffset.value / 6 + 'deg',
}))

watch([visiblePool, currentIndex], ([pool, index]) => {
  for (const step of [-1, 1]) {
    new Image().src = pool[(index + step + pool.length) % pool.length].img
  }
}, { immediate: true })

function haptic(ms) {
  if (soundOn.value) vibrate(ms)
}

function go(dir) {
  const pool = visiblePool.value
  if (isDrawing.value || pool.length < 2) return
  direction.value = dir
  currentIndex.value = (currentIndex.value + dir + pool.length) % pool.length
  haptic(12)
}

function setCat(key) {
  if (isDrawing.value || cat.value === key) return
  const previous = categories.findIndex((item) => item.key === cat.value)
  const next = categories.findIndex((item) => item.key === key)
  direction.value = Math.sign(next - previous)
  cat.value = key
  currentIndex.value = 0
  haptic(12)
}

async function openBox() {
  if (isDrawing.value || isDragging.value || resultDialog.value?.open) return

  const pool = visiblePool.value
  result.value = pool[Math.floor(Math.random() * pool.length)]
  isDrawing.value = true
  haptic(12)

  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches && cardTravel.value.animate) {
    const card = cardTravel.value.getBoundingClientRect()
    const slot = shopSlot.value.getBoundingClientRect()
    const landingScale = 0.32
    const landingY = slot.top + slot.height / 2 - (card.top + card.height * (1 + landingScale) / 2)
    const duration = 520
    cardFlight = cardTravel.value.animate([
      { transform: 'none', opacity: 1 },
      { transform: 'translateY(-12px) rotateY(-16deg) scale(1.04)', opacity: 1, offset: 0.2 },
      { transform: 'translateY(' + landingY * 0.72 + 'px) rotateY(56deg) scale(0.62)', opacity: 0.92, offset: 0.72 },
      { transform: 'translateY(' + landingY + 'px) rotateY(82deg) scale(' + landingScale + ')', opacity: 0 },
    ], { duration, easing: 'cubic-bezier(0.45, 0, 0.25, 1)', fill: 'forwards' })
    shopSlot.value.animate([
      { transform: 'none', offset: 0 },
      { transform: 'none', offset: 0.76 },
      { transform: 'scale(1.08)', offset: 0.9 },
      { transform: 'none' },
    ], { duration })
    try {
      await cardFlight.finished
    } catch {
      return
    }
  }

  await nextTick()
  resultDialog.value?.showModal()
  cardFlight?.cancel()
  cardFlight = null
  isDrawing.value = false
  haptic(18)
}

function closeResult() {
  resultDialog.value?.close()
}

function onPointerDown(event) {
  if (isDrawing.value || !event.isPrimary || event.button !== 0) return
  if (event.target.closest('.side-controls')) return
  gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp }
}

function onPointerMove(event) {
  if (gesture?.id !== event.pointerId) return
  const distance = event.clientX - gesture.x
  if (!isDragging.value) {
    if (Math.abs(distance) < 8 || Math.abs(distance) < Math.abs(event.clientY - gesture.y)) return
    isDragging.value = true
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  dragOffset.value = Math.sign(distance) * 100 * (1 - Math.exp(-Math.abs(distance) / 100))
}

function finishPointer(event) {
  if (gesture?.id !== event.pointerId) return
  // Touch first captures on the card. Transferring capture to the stage also emits a lost-capture event.
  if (event.type === 'lostpointercapture' && event.target !== event.currentTarget) return
  const distance = event.clientX - gesture.x
  const speed = Math.abs(distance) / Math.max(1, event.timeStamp - gesture.time)
  const shouldSwitch = event.type === 'pointerup' && isDragging.value &&
    (Math.abs(distance) >= 48 || (Math.abs(distance) >= 24 && speed >= 0.35))
  gesture = null
  isDragging.value = false
  dragOffset.value = 0
  if (shouldSwitch) go(distance < 0 ? 1 : -1)
}

function onKeydown(event) {
  if (event.defaultPrevented || resultDialog.value?.open || event.altKey || event.ctrlKey || event.metaKey) return
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault()
    go(event.key === 'ArrowLeft' ? -1 : 1)
  } else if ((event.key === 'Enter' || event.key === ' ') && !event.target.closest?.('button')) {
    event.preventDefault()
    if (!event.repeat) openBox()
  } else if (event.key === 'Escape') {
    emit('close')
  }
}

onMounted(() => page.value.focus({ preventScroll: true }))
onBeforeUnmount(() => cardFlight?.cancel())
</script>

<template>
  <div ref="page" class="gacha-page" :style="stageStyle" tabindex="-1" @keydown="onKeydown">
    <div class="grain" aria-hidden="true"></div>

    <div class="frame">
      <header class="top-row">
        <div class="brand">
          <span class="brand-dot" aria-hidden="true">H</span>
          <span class="brand-name">HloveL</span>
        </div>
        <nav class="pills" aria-label="盲盒分类">
          <button
            v-for="c in categories"
            :key="c.key"
            class="pill"
            :class="{ on: cat === c.key }"
            :aria-pressed="cat === c.key"
            :aria-disabled="isDrawing"
            @click="setCat(c.key)"
          >{{ c.label }}</button>
        </nav>
        <div class="top-actions">
          <button class="sound-btn" :class="{ on: soundOn }" @click="soundOn = !soundOn" aria-label="震动反馈" :aria-pressed="soundOn">
            {{ soundOn ? 'ON' : 'OFF' }}
          </button>
          <button class="close-btn" @click="emit('close')" aria-label="退出心动盲盒">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
        </div>
      </header>

      <div class="hero-copy">
        <h1>心动盲盒</h1>
        <p>左右滑动翻看，开启今日惊喜</p>
      </div>

      <div
        class="card-stage"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="finishPointer"
        @pointercancel="finishPointer"
        @pointerleave="finishPointer"
        @lostpointercapture="finishPointer"
      >
        <div class="ghost-num" aria-hidden="true">
          <Transition name="preview">
            <span :key="numberLabel">{{ numberLabel }}</span>
          </Transition>
        </div>
        <div ref="cardTravel" class="card-travel">
          <button class="card-3d" :class="{ dragging: isDragging }" :style="cardTransform" :aria-disabled="isDrawing" @click="openBox" aria-label="开启盲盒卡片">
            <Transition name="preview">
              <span :key="current.img" class="card-preview" aria-hidden="true">
                <img :src="current.img" alt="" draggable="false" />
                <span class="card-shine"></span>
                <span class="card-tag">{{ current.en }}</span>
                <span class="card-index">{{ numberLabel }}</span>
              </span>
            </Transition>
          </button>
        </div>
        <div class="side-controls">
          <button class="round-ctrl" :aria-disabled="isDrawing" @click="go(-1)" aria-label="上一个盲盒">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7" /></svg>
          </button>
          <button class="round-ctrl" :aria-disabled="isDrawing" @click="go(1)" aria-label="下一个盲盒">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 5 7 7-7 7" /></svg>
          </button>
        </div>
      </div>

      <div ref="shopSlot" class="shop-slot" aria-hidden="true"></div>

      <div class="meta" aria-live="polite" aria-atomic="true">
        <span class="meta-type">{{ current.type }}</span>
        <span class="meta-title">{{ current.title }}</span>
      </div>

      <button class="draw-btn" :aria-disabled="isDrawing" @click="openBox">
        <span>{{ isDrawing ? '正在开启…' : '开启今日惊喜' }}</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
      </button>
    </div>

    <dialog ref="resultDialog" class="result-dialog" aria-labelledby="gacha-result-title" @click.self="closeResult">
      <div v-if="result" :style="{ '--result-accent': result.accent }">
        <div class="result-img-wrap">
          <img :src="result.img" alt="" />
          <span class="result-num">{{ resultNo }}</span>
        </div>
        <div class="result-body">
          <span class="result-type">{{ result.type }}</span>
          <h2 id="gacha-result-title">{{ result.title }}</h2>
          <p>{{ result.desc }}</p>
          <button class="accept-btn" autofocus @click="closeResult">美滋滋地收下 🥰</button>
        </div>
      </div>
    </dialog>
  </div>
</template>

<style scoped>
.gacha-page {
  --ink: #2d1b13;
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
  position: fixed;
  inset: 0;
  z-index: 100;
  overflow: auto;
  overscroll-behavior: contain;
  background-color: var(--stage-bg);
  background-color: color-mix(in srgb, var(--accent) 18%, color-mix(in srgb, var(--stage-bg) 56%, #fff2d9));
  background-image: radial-gradient(ellipse at 50% 42%, #fff7e5a6, transparent 64%);
  color: var(--ink);
  transition: background-color 300ms ease;
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
}
.gacha-page:focus { outline: none; }
.gacha-page button:focus-visible { outline: 2px solid var(--ink); outline-offset: 3px; }
.gacha-page button[aria-disabled="true"] { cursor: wait; }

.grain {
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0.2;
  background-image:
    radial-gradient(#ffffff80 0.6px, transparent 0.7px),
    radial-gradient(#3c1e003d 0.6px, transparent 0.7px);
  background-size: 9px 9px, 13px 13px;
  background-position: 0 0, 5px 7px;
}
.frame {
  position: relative;
  width: min(100%, 640px);
  min-height: 100%;
  margin: 0 auto;
  padding: max(14px, env(safe-area-inset-top)) max(18px, env(safe-area-inset-right))
    max(18px, env(safe-area-inset-bottom)) max(18px, env(safe-area-inset-left));
  display: flex;
  flex-direction: column;
}

.top-row { display: flex; align-items: center; gap: 10px; }
.brand { display: flex; align-items: center; gap: 8px; }
.brand-dot {
  width: 28px;
  height: 28px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: var(--ink);
  color: #fff7e8;
  font-size: 13px;
  font-weight: 800;
}
.brand-name { font-size: 13px; font-weight: 800; letter-spacing: 0.02em; }
.pills {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  margin: 0 auto;
  padding: 3px;
  border: 1px solid #ffffffa8;
  border-radius: 999px;
  background: #fff6e84d;
}
.pill, .sound-btn, .close-btn, .round-ctrl, .draw-btn, .accept-btn {
  font-family: inherit;
  cursor: pointer;
}
.pill {
  min-width: 0;
  min-height: 40px;
  padding: 4px 12px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--ink);
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  transition: background-color 180ms ease, color 180ms ease;
}
.pill.on, .sound-btn.on { background: var(--ink); color: #fff7e8; }
.top-actions { display: flex; align-items: center; gap: 8px; margin-left: auto; }
.close-btn, .sound-btn, .round-ctrl {
  min-width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  border: 1px solid #2d1b135c;
  border-radius: 999px;
  background: #fff6e833;
  color: var(--ink);
  transition: transform 150ms var(--ease-out);
}
.close-btn { background: var(--ink); color: #fff7e8; }
.close-btn svg, .round-ctrl svg { width: 18px; height: 18px; }
.sound-btn { padding: 0 10px; font-size: 10px; font-weight: 800; letter-spacing: 0.06em; }

.hero-copy { margin-top: clamp(18px, 4vh, 42px); }
.hero-copy h1 { font-size: clamp(36px, 7vw, 58px); font-weight: 800; line-height: 1.06; letter-spacing: -0.05em; }
.hero-copy p { margin-top: 10px; font-size: 13px; font-weight: 600; }

.card-stage {
  position: relative;
  z-index: 2;
  display: grid;
  place-items: center;
  flex: 1 0 auto;
  padding: 26px 0 22px;
  perspective: 1100px;
  touch-action: pan-y;
}
.ghost-num {
  --preview-offset: 28px;
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  pointer-events: none;
  user-select: none;
  overflow: hidden;
  color: transparent;
  -webkit-text-stroke: 1.5px #fff9e9cc;
  font-size: clamp(212px, min(66vw, 38vh), 340px);
  font-weight: 800;
  line-height: 1;
  letter-spacing: -0.08em;
}
.ghost-num span { grid-area: 1 / 1; padding-right: 0.08em; translate: 0 -17%; }
.card-travel {
  position: relative;
  transform-style: preserve-3d;
}
.card-3d {
  --preview-offset: 58px;
  position: relative;
  display: block;
  width: clamp(144px, min(48vw, 29vh), 248px);
  aspect-ratio: 3 / 4;
  overflow: hidden;
  border-radius: 17px;
  border: 3px solid #fff8ec;
  background: #f3dcc1;
  box-shadow: 0 28px 48px #49270a46, 0 3px 8px #49270a32;
  cursor: grab;
  transform: translateX(var(--drag-x)) rotateY(calc(-12deg + var(--drag-tilt))) rotateX(5deg) rotateZ(-5deg);
  transition: transform 220ms var(--ease-out);
}
.card-3d.dragging { cursor: grabbing; transition: none; }
.card-preview { position: absolute; inset: 0; pointer-events: none; }
.card-preview img { width: 100%; height: 100%; display: block; object-fit: cover; }
.card-shine {
  position: absolute;
  inset: 0;
  background: linear-gradient(115deg, #ffffff42, transparent 38%, #00000026);
}
.card-tag, .card-index {
  position: absolute;
  color: #fff;
  font: 800 11px/1.2 system-ui, sans-serif;
  letter-spacing: 0.1em;
}
.card-tag { left: 10px; bottom: 10px; padding: 6px 9px; border-radius: 999px; background: #1b1716ce; }
.card-index { right: 10px; top: 10px; text-shadow: 0 1px 6px #000; }
.preview-enter-active, .preview-leave-active {
  transition: transform 240ms var(--ease-out), opacity 200ms var(--ease-out);
}
.preview-enter-from { opacity: 0; transform: translateX(calc(var(--preview-direction) * var(--preview-offset))); }
.preview-leave-to { opacity: 0; transform: translateX(calc(-1 * var(--preview-direction) * var(--preview-offset))); }

.side-controls {
  position: absolute;
  right: 0;
  top: 50%;
  display: flex;
  flex-direction: column;
  gap: 10px;
  transform: translateY(-50%);
}

.shop-slot {
  width: clamp(86px, 32%, 126px);
  height: 7px;
  margin: 2px auto 17px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--accent) 70%, var(--ink));
  box-shadow: inset 0 2px 3px #2d1b135c, 0 1px 0 #fffaefb3;
}
.meta { text-align: center; margin-bottom: 15px; }
.meta-type { display: block; font-size: 12px; font-weight: 700; }
.meta-title { display: block; margin-top: 4px; font-size: 22px; font-weight: 800; }

.draw-btn, .accept-btn {
  min-height: 50px;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  border: 0;
  border-radius: 999px;
  background: var(--ink);
  color: #fff7e8;
  font-weight: 700;
  font-size: 15px;
  transition: transform 150ms var(--ease-out);
}
.draw-btn svg { width: 18px; height: 18px; }
.draw-btn:active, .accept-btn:active, .round-ctrl:active, .close-btn:active, .sound-btn:active { transform: scale(0.97); }

.result-dialog {
  position: fixed;
  inset: 0;
  width: min(360px, calc(100% - 36px));
  max-width: none;
  max-height: calc(100% - 36px);
  margin: auto;
  padding: 0;
  overflow: auto;
  overscroll-behavior: contain;
  border: 0;
  border-radius: 22px;
  background: #fbf1e1;
  color: var(--ink);
  box-shadow: 0 24px 60px #27130861;
}
.result-dialog[open] { animation: result-reveal 280ms var(--ease-out) both; }
.result-dialog::backdrop { background: #241509ad; animation: fade-in 200ms ease-out both; }
@keyframes fade-in { from { opacity: 0; } }
@keyframes result-reveal {
  from { transform: translateY(16px) scale(0.96); opacity: 0; }
}
.result-img-wrap { position: relative; height: clamp(120px, 29vh, 240px); overflow: hidden; }
.result-img-wrap img { width: 100%; height: 100%; object-fit: cover; display: block; }
.result-num {
  position: absolute;
  right: 14px;
  top: 10px;
  font-size: 42px;
  font-weight: 800;
  line-height: 1;
  color: transparent;
  -webkit-text-stroke: 1.5px #ffffffe6;
}
.result-body { padding: 20px 22px 24px; text-align: center; }
.result-type {
  font-size: 12px;
  font-weight: 800;
  color: color-mix(in srgb, var(--result-accent) 68%, var(--ink));
}
.result-body h2 { margin: 8px 0; font-size: 23px; font-weight: 800; }
.result-body p { margin: 0 0 18px; font-size: 14px; line-height: 1.6; }

@media (max-width: 460px) {
  .top-row { flex-wrap: wrap; }
  .pills { order: 1; width: 100%; }
  .pill { flex: 1; padding-inline: 5px; }
}

@media (max-height: 640px) {
  .hero-copy { margin-top: 14px; }
  .hero-copy h1 { font-size: 32px; }
  .hero-copy p { margin-top: 6px; }
  .card-stage { padding-block: 12px; }
  .card-3d { width: clamp(84px, calc((100vh - 260px) * 0.75), 156px); }
  .ghost-num { font-size: clamp(112px, 30vh, 164px); }
  .ghost-num span { translate: 0 -5%; }
  .shop-slot { margin-bottom: 9px; }
  .meta { margin-bottom: 10px; }
  .meta-title { font-size: 18px; }
}

@media (orientation: landscape) and (max-height: 460px) and (min-width: 540px) {
  .frame {
    display: grid;
    grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
    grid-template-rows: auto 1fr auto auto;
    column-gap: 20px;
  }
  .top-row { grid-column: 1 / -1; }
  .hero-copy { grid-area: 2 / 1; align-self: center; margin-top: 0; }
  .meta { grid-area: 3 / 1; text-align: left; }
  .draw-btn { grid-area: 4 / 1; }
  .card-stage { grid-area: 2 / 2 / 4; }
  .card-3d { width: clamp(96px, 38vh, 144px); }
  .shop-slot { grid-area: 4 / 2; align-self: start; }
}

@media (prefers-reduced-motion: reduce) {
  .gacha-page, .card-3d, .draw-btn, .accept-btn, .round-ctrl, .close-btn, .sound-btn { transition: none; }
  .card-3d { transform: rotateZ(-5deg); }
  .preview-enter-active, .preview-leave-active { transition: opacity 120ms ease-out; }
  .preview-enter-from, .preview-leave-to { transform: none; }
  .result-dialog[open] { animation: fade-in 140ms ease-out both; }
  .draw-btn:active, .accept-btn:active, .round-ctrl:active, .close-btn:active, .sound-btn:active { transform: none; }
}
</style>
