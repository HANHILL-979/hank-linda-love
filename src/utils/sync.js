// 数据库迁移/切换后的一次性缓存重置标记：
// 保证各页面重新做一次全量初始化，之后走本地缓存 + 增量拉取（只拉新信息）
// v2：清理聊天缓存里残留的测试图片占位（[图片] / 破图 dataURL），并配合 iMessage 新版 UI 全量重建
const MIGRATION_KEY = 'hloveL_sync_version_v3'
const CACHE_OWNER_KEY = 'hlovel_cache_owner'
const DATA_KEYS = [
  CACHE_OWNER_KEY,
  'chat_history_cache',
  'moments_cache',
  'moments_last_sync',
  'diaries_cache',
  'diaries_last_sync',
  'couple_tasks_cache',
  'couple_tasks_last_sync',
  'chat_last_read',
]

// 清除云端数据缓存；不会删除本机自定义壁纸、情话或其他设置。
export function clearCloudCache() {
  try { DATA_KEYS.forEach((key) => localStorage.removeItem(key)) } catch { /* storage unavailable */ }
}

export function ensureMigratedSync() {
  try {
    if (localStorage.getItem(MIGRATION_KEY) === '1') return
    clearCloudCache()
    localStorage.setItem(MIGRATION_KEY, '1')
  } catch (e) {
    /* 忽略隐私模式下的存储限制 */
  }
}

// 仅在已验证账号后恢复缓存；不同账号或首次升级先全量重建。
export function prepareCloudCache(userId) {
  ensureMigratedSync()
  try {
    if (localStorage.getItem(CACHE_OWNER_KEY) !== userId) {
      clearCloudCache()
      localStorage.setItem(CACHE_OWNER_KEY, userId)
    }
  } catch { /* storage unavailable */ }
}
