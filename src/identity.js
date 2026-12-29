import { ref, readonly, computed } from 'vue'

// 双人资料：展示名 + 头像 + 照片头像 + 性别主题（数据库标识仍为 user_a/user_b，不动历史数据）
// 性别映射：linda=girl(女生/治愈主题)，hank=boy(男生/玻璃日落主题)
const PROFILES = {
  user_a: { name: 'linda', avatar: '🌴', img: '/static/photo1.jpg', role: 'girl' },
  user_b: { name: 'hank', avatar: '🥥', img: '/static/photo8.jpg', role: 'boy' },
}
const ID_TO_NAME = {
  user_a: 'linda',
  user_b: 'hank',
}
export const identityNames = ID_TO_NAME
export const identityProfiles = PROFILES

// 只有 AuthGate 校验服务器成员映射后才能设置。不信任 URL/localStorage。
const verifiedIdentity = ref(null)
export const identity = readonly(verifiedIdentity)

export function setVerifiedIdentity(profileId) {
  if (profileId !== null && profileId !== 'user_a' && profileId !== 'user_b') {
    throw new Error('Invalid member profile')
  }
  verifiedIdentity.value = profileId
}

// 当前身份展示名（如 "linda"）
export const displayName = computed(() => ID_TO_NAME[identity.value])

// 对方身份 id
export const otherIdentity = computed(() => identity.value === null ? null : (identity.value === 'user_a' ? 'user_b' : 'user_a'))

// 按数据库 sender 值取昵称（兼容历史数据）
export function nameOf(sender) {
  if (PROFILES[sender]) return PROFILES[sender].name
  if (sender === '小郭') return 'linda'
  if (sender === '黄其宏') return 'hank'
  return sender || ''
}
