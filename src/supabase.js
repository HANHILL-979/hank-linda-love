import { createClient } from '@supabase/supabase-js'

const testUrl = import.meta.env.VITE_SUPABASE_URL
const testKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
if (Boolean(testUrl) !== Boolean(testKey)) {
  throw new Error('Set both VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, or neither.')
}

const SUPABASE_URL = testUrl || 'https://blrmumwafirwbkhywmew.supabase.co'
const SUPABASE_KEY = testKey || 'sb_publishable_PJvm8coi0M2-_3kxGWAjYQ_bsx5x2x7'

// Supabase 单例，全应用共用同一个客户端
export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY)
