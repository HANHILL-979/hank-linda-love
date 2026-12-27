import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = 'https://blrmumwafirwbkhywmew.supabase.co'
const SUPABASE_KEY = 'sb_publishable_PJvm8coi0M2-_3kxGWAjYQ_bsx5x2x7'

// Supabase 单例，全应用共用同一个客户端
export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY)
