<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { showToast } from 'vant'
import { supabase } from '../supabase'
import { identity, identityProfiles, displayName } from '../identity'
import { vibrate } from '../utils/image'
import { triggerBirthdayEffect } from '../utils/birthday'

const props = defineProps({
  active: { type: Boolean, default: true },
})
const emit = defineEmits(['open-page', 'switch-role'])

const showPokeEffect = ref(false)
const pokeSenderName = ref('')
let pokeTimer = null
const pokeCountA = ref(0) // user_a（linda）累计戳的次数
const pokeCountB = ref(0) // user_b（hank）累计戳的次数
const progress = ref(99)

// 男女统一使用同一套治愈系个人页样式，仅身份相关信息按账号区分
const themeClass = computed(() => 'theme-female')
const myName = computed(() => displayName.value)
const myAvatar = computed(() => identityProfiles[identity.value].img)
const partnerName = computed(() => (identity.value === 'user_a' ? 'hank' : 'linda'))
const roleLabel = computed(() => (identity.value === 'user_a' ? '女主角' : '男主角'))
const roleDesc = computed(() => '爱你漂亮的宝宝')
// 我的/TA 的戳一戳次数展示
const myPokes = computed(() => (identity.value === 'user_a' ? pokeCountA.value : pokeCountB.value))
const partnerPokes = computed(() => (identity.value === 'user_a' ? pokeCountB.value : pokeCountA.value))

function goPage(name, trigger) {
  emit('open-page', name, trigger)
}

// ---- 戳一戳 ----
async function pokePartner() {
  vibrate(15)
  pokeSenderName.value = myName.value
  showPokeEffect.value = true
  setTimeout(() => {
    showPokeEffect.value = false
  }, 3500)
  try {
    const { error } = await supabase
      .from('love_poke')
      .insert([{ sender: identity.value, create_time: Date.now(), is_read: false }])
    if (error) throw error
    fetchPokeStats()
  } catch (e) {
    showToast('发送思念失败：请先在 Supabase 执行 supabase-setup.sql')
  }
}

function closePoke() {
  showPokeEffect.value = false
}

// 每 3 秒检查对方未读的戳（复刻 Linda1 轮询节奏）
function startReceivingPokes() {
  stopReceivingPokes()
  pokeTimer = setTimeout(async () => {
    if (props.active) await checkUnreadPokes()
    startReceivingPokes()
  }, 3000)
}
function stopReceivingPokes() {
  if (pokeTimer) {
    clearTimeout(pokeTimer)
    pokeTimer = null
  }
}

async function checkUnreadPokes() {
  if (showPokeEffect.value) return
  try {
    const partnerRole = identity.value === 'user_a' ? 'user_b' : 'user_a'
    const { data, error } = await supabase
      .from('love_poke')
      .select('id, sender')
      .eq('sender', partnerRole)
      .eq('is_read', false)
    if (error) return
    const unreadPokes = data || []
    if (unreadPokes.length > 0) {
      vibrate(400)
      pokeSenderName.value = partnerName.value
      showPokeEffect.value = true
      setTimeout(() => {
        showPokeEffect.value = false
      }, 4000)
      for (const poke of unreadPokes) {
        await supabase.from('love_poke').update({ is_read: true }).eq('id', poke.id)
      }
      fetchPokeStats()
    }
  } catch (e) {
    /* 静默 */
  }
}

async function fetchPokeStats() {
  try {
    const [resA, resB] = await Promise.all([
      supabase.from('love_poke').select('id', { count: 'exact', head: true }).eq('sender', 'user_a'),
      supabase.from('love_poke').select('id', { count: 'exact', head: true }).eq('sender', 'user_b'),
    ])
    pokeCountA.value = resA.count || 0
    pokeCountB.value = resB.count || 0
  } catch (e) {
    console.error('获取戳一戳统计失败', e)
  }
}

watch(
  () => props.active,
  (v) => {
    if (v) {
      fetchPokeStats()
      checkUnreadPokes()
    }
  }
)

onMounted(() => {
  startReceivingPokes()
  fetchPokeStats()
  // 女生账号打开页面时触发蛋糕特效
  if (identity.value === 'user_a') {
    triggerBirthdayEffect()
  }
})

onUnmounted(() => {
  stopReceivingPokes()
})
</script>

<template>
  <div class="mine-page scroll-area" :class="themeClass">
    <!-- 男女统一个人页 -->
    <div class="profile-card" @click="emit('switch-role')">
      <div class="profile-left">
        <div class="avatar-wrap">
          <img class="avatar" :src="myAvatar" alt="" />
        </div>
        <div class="profile-meta">
          <span class="profile-name">{{ myName }}</span>
          <span class="profile-role">{{ roleLabel }}</span>
          <span class="profile-desc">{{ roleDesc }}</span>
          <div class="badge-row">
            <span class="badge-pill">甜度 {{ progress }}%</span>
            <span class="badge-pill soft">最美宝宝</span>
          </div>
        </div>
      </div>
      <div class="profile-right">
        <div class="sweet-chip">Love</div>
        <div class="switch">⇄</div>
      </div>
    </div>

    <div class="action-grid">
      <div class="action-card diary-card" @click="goPage('diary')">
        <div class="card-icon">📖</div>
        <span class="card-title">心情日历</span>
        <span class="card-desc">记录点滴情绪</span>
      </div>
      <div class="action-card record-card" @click="goPage('record')">
        <div class="card-icon">✅</div>
        <span class="card-title">清单</span>
        <span class="card-desc">100件小事</span>
      </div>
      <button type="button" class="action-card gacha-card" @click="goPage('gacha', $event.currentTarget)">
        <span class="card-icon" aria-hidden="true">🎀</span>
        <span class="card-title">心动盲盒</span>
        <span class="card-desc">今天干点啥</span>
      </button>
      <div class="action-card quiz-card" @click="goPage('quiz')">
        <div class="card-icon">💞</div>
        <span class="card-title">默契挑战</span>
        <span class="card-desc">测一测同步率</span>
      </div>
      <div class="action-card nebula-card" @click="goPage('nebula')">
        <div class="card-icon">🌌</div>
        <span class="card-title">情绪星云</span>
        <span class="card-desc">捏卡片读情话</span>
      </div>
      <div class="action-card poke-card" @click="pokePartner">
        <div class="card-icon">💌</div>
        <span class="card-title">戳一戳</span>
        <span class="card-desc">霸屏想念你</span>
      </div>
    </div>

    <div class="menu-group">
      <div class="menu-title">宝宝专属</div>
      <div class="menu-item">
        <span class="label">宝宝生日</span>
        <span class="value">2005-07-05</span>
      </div>
      <div class="menu-item">
        <span class="label">enchanted</span>
        <span class="value">{{ partnerName }}</span>
      </div>
      <div class="menu-item">
        <span class="label">小瓷宝宝</span>
        <span class="value">温柔进行中</span>
      </div>
      <div class="menu-item">
        <span class="label">戳一戳次数</span>
        <span class="value">我 {{ myPokes }} / TA {{ partnerPokes }}</span>
      </div>
    </div>

    <div class="footer-text">Love you to the moon and back</div>

    <!-- 戳一戳全屏动效 -->
    <div v-if="showPokeEffect" class="poke-overlay" @click="closePoke">
      <div class="poke-content">
        <div class="big-heart pulse">💖</div>
        <span class="poke-text">{{ pokeSenderName }} 正在疯狂想你！</span>
        <span class="poke-subtext">BiubiuBiu 接收到爱意了吗</span>
        <div class="poke-sparks">
          <span class="spark s1">✨</span>
          <span class="spark s2">💫</span>
          <span class="spark s3">✨</span>
          <span class="spark s4">💫</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mine-page {
  flex: 1;
  /* 底部留出悬浮 Dock 空间，背景图仍铺满、左右留白可透出页面内容 */
  padding: 16px 16px 104px;
  box-sizing: border-box;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  position: relative;
  min-height: 0;
}
.theme-female {
  background:
    linear-gradient(180deg, rgba(10, 10, 15, 0.25) 0%, rgba(10, 10, 15, 0.40) 50%, rgba(10, 10, 15, 0.55) 100%),
    url('/female-bg.jpg') center / cover no-repeat;
}
.theme-female::before {
  content: none;
}
.theme-female::after {
  content: none;
}
.mine-page > * { position: relative; z-index: 1; }

/* 个人页资料卡：唯一的视觉焦点毛玻璃卡片（iOS 液态玻璃） */
.profile-card {
  position: relative;
  overflow: hidden;
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: center;
  padding: 18px;
  border-radius: 26px;
  margin-bottom: 20px;
  backdrop-filter: blur(24px) saturate(160%);
  -webkit-backdrop-filter: blur(24px) saturate(160%);
  border: 1px solid rgba(255, 255, 255, 0.16);
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.22);
  background: rgba(255, 255, 255, 0.1);
  cursor: pointer;
  transition: transform 0.18s cubic-bezier(0.23, 1, 0.32, 1);
}
.profile-card:active { transform: scale(0.98); }
.profile-card::after {
  content: "";
  position: absolute;
  inset: 0;
  background:
    radial-gradient(circle at top right, rgba(255, 255, 255, 0.32), transparent 50%),
    radial-gradient(circle at bottom left, rgba(255, 183, 197, 0.14), transparent 45%);
  opacity: 0.7;
  pointer-events: none;
}
.profile-left { position: relative; z-index: 2; display: flex; gap: 14px; align-items: center; min-width: 0; }
.avatar-wrap {
  width: 78px;
  height: 78px;
  padding: 3px;
  border-radius: 26px;
  flex-shrink: 0;
  background: rgba(255, 255, 255, 0.55);
  box-shadow: 0 10px 18px rgba(255, 183, 197, 0.25);
}
.avatar { width: 100%; height: 100%; border-radius: 22px; object-fit: cover; }
.profile-meta { flex: 1; min-width: 0; }
.profile-name { display: block; font-size: 22px; font-weight: 800; margin-bottom: 4px; color: #fff; }
.profile-role {
  display: inline-flex;
  font-size: 12px;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(255, 183, 197, 0.25);
  color: #fff;
  margin-bottom: 8px;
}
.profile-desc { display: block; font-size: 13px; line-height: 1.7; color: rgba(255, 255, 255, 0.85); }
.badge-row { display: flex; gap: 8px; margin-top: 10px; flex-wrap: wrap; }
.badge-pill {
  font-size: 11px;
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.15);
  color: #fff;
  border: 1px solid rgba(255, 255, 255, 0.2);
}
.badge-pill.soft { background: rgba(255, 217, 61, 0.15); border-color: rgba(255, 217, 61, 0.3); }
.profile-right { position: relative; z-index: 2; display: flex; flex-direction: column; align-items: center; gap: 10px; }
.sweet-chip {
  font-size: 11px;
  letter-spacing: 1px;
  text-transform: uppercase;
  padding: 6px 12px;
  border-radius: 999px;
  background: linear-gradient(135deg, #ffb7c5, #ffd93d);
  color: #5a3947;
  box-shadow: 0 8px 16px rgba(255, 183, 197, 0.3);
}
.switch {
  width: 32px;
  height: 32px;
  border-radius: 999px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  background: rgba(255, 255, 255, 0.7);
  color: #7a5c68;
}

/* 功能入口宫格：iOS 风格克制卡片（不重复堆毛玻璃，仅半透明底 + 精致描边） */
.action-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; margin-bottom: 20px; }
.action-card {
  padding: 16px;
  border-radius: 20px;
  cursor: pointer;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.08);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.08);
  transition: transform 0.16s cubic-bezier(0.23, 1, 0.32, 1), background 0.16s ease-out;
}
.action-card:active { transform: scale(0.96); background: rgba(255, 255, 255, 0.16); }
.card-icon {
  width: 46px;
  height: 46px;
  border-radius: 15px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22px;
  margin-bottom: 10px;
  box-shadow: 0 6px 14px rgba(0, 0, 0, 0.22);
  transition: transform 0.18s cubic-bezier(0.23, 1, 0.32, 1);
}
.action-card:active .card-icon { transform: scale(1.06); }
.diary-card .card-icon { background: linear-gradient(135deg, #ff8ab2, #ff6b9d); }
.record-card .card-icon { background: linear-gradient(135deg, #ffd93d, #ffb347); }
.gacha-card .card-icon { background: linear-gradient(135deg, #ff9a9e, #f5576c); }
.gacha-card { font: inherit; text-align: left; }
.gacha-card:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }
.quiz-card .card-icon { background: linear-gradient(135deg, #5ad1e5, #4aa8ff); }
.nebula-card .card-icon { background: linear-gradient(135deg, #a18cd1, #7b5cdd); }
.poke-card .card-icon { background: linear-gradient(135deg, #ff8ab2, #ffd93d); }
.card-title { display: block; font-size: 15px; font-weight: 800; margin-bottom: 4px; color: #fff; }
.card-desc { display: block; font-size: 11px; opacity: 0.72; color: rgba(255, 255, 255, 0.85); }

/* 宝宝专属菜单：iOS 分组列表风格（inset grouped），与上方宫格一致的克制半透明底、不叠毛玻璃 */
.menu-group {
  padding: 6px 18px;
  border-radius: 20px;
  margin-bottom: 16px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.1);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.08);
}
.menu-title {
  display: block;
  font-size: 13px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: rgba(255, 255, 255, 0.92);
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
  padding: 14px 2px 8px;
}
.menu-item {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: center;
  padding: 14px 2px;
  border-bottom: 0.5px solid rgba(255, 255, 255, 0.2);
  min-height: 44px;
  transition: background 0.15s ease-out;
}
.menu-item:active { background: rgba(255, 255, 255, 0.08); }
.menu-item:last-child { border-bottom: none; }
.label { font-size: 15px; font-weight: 600; color: #fff; text-shadow: 0 1px 3px rgba(0, 0, 0, 0.3); }
.value { font-size: 14px; color: rgba(255, 255, 255, 0.96); text-align: right; text-shadow: 0 1px 3px rgba(0, 0, 0, 0.3); }

.footer-text { text-align: center; font-size: 12px; opacity: 0.6; margin: 8px 0 16px; color: var(--female-text); }

/* 生日蛋糕特效 */
.birthday-cake-overlay {
  display: none;
}

/* 戳一戳全屏动效 */
.poke-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.78);
  z-index: 1000;
  display: flex;
  justify-content: center;
  align-items: center;
  cursor: pointer;
  animation: pokeFade 0.2s ease-out;
}
@keyframes pokeFade {
  from { opacity: 0; }
  to { opacity: 1; }
}
.poke-content { text-align: center; }
.big-heart { font-size: 110px; margin-bottom: 16px; }
.pulse { animation: heartPop 0.3s cubic-bezier(0.18, 0.89, 0.32, 1.28) both, heartPulse 1.2s 0.3s ease-in-out infinite; }
.poke-text { display: block; color: #fff; font-size: 18px; font-weight: 800; margin-bottom: 8px; }
.poke-subtext { display: block; color: rgba(255, 255, 255, 0.8); font-size: 13px; }
.poke-sparks { position: relative; width: 140px; height: 40px; margin: 10px auto 0; }
.spark { position: absolute; font-size: 18px; opacity: 0; animation: sparkle 1.6s ease-in-out infinite; }
.s1 { left: 0; top: 10px; animation-delay: 0s; }
.s2 { left: 35px; top: 0; animation-delay: 0.3s; }
.s3 { left: 70px; top: 12px; animation-delay: 0.6s; }
.s4 { left: 105px; top: 2px; animation-delay: 0.9s; }
@keyframes heartPulse {
  0% { transform: scale(1); }
  50% { transform: scale(1.08); }
  100% { transform: scale(1); }
}
@keyframes sparkle {
  0% { transform: translateY(0); opacity: 0; }
  30% { opacity: 1; }
  60% { transform: translateY(-6px); opacity: 0.9; }
  100% { transform: translateY(-12px); opacity: 0; }
}
@keyframes heartPop {
  from { transform: scale(0.6); opacity: 0; }
  to { transform: scale(1); opacity: 1; }
}

/* 无障碍：减弱动态效果时爱心/星光只保留透明度变化 */
@media (prefers-reduced-motion: reduce) {
  .poke-overlay { animation: none; }
  .pulse { animation: heartPop 0.2s ease-out both; }
  .spark { animation-name: sparkleStill; }
}
@keyframes sparkleStill {
  0% { opacity: 0; }
  30% { opacity: 1; }
  60% { opacity: 0.9; }
  100% { opacity: 0; }
}
</style>
