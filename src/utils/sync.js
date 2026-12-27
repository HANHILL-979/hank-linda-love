// 数据库迁移/切换后的一次性缓存重置标记：
// 保证各页面重新做一次全量初始化，之后走本地缓存 + 增量拉取（只拉新信息）
// v2：清理聊天缓存里残留的测试图片占位（[图片] / 破图 dataURL），并配合 iMessage 新版 UI 全量重建
const MIGRATION_KEY = 'hloveL_sync_version_v2'
const DATA_KEYS = [
  'chat_history_cache',
  'moments_cache',
  'moments_last_sync',
  'diaries_cache',
  'diaries_last_sync',
  'couple_tasks_cache',
  'couple_tasks_last_sync',
]

export function ensureMigratedSync() {
  try {
    if (localStorage.getItem(MIGRATION_KEY) === '1') return
    DATA_KEYS.forEach((key) => localStorage.removeItem(key))
    localStorage.setItem(MIGRATION_KEY, '1')
  } catch (e) {
    /* 忽略隐私模式下的存储限制 */
  }
}
