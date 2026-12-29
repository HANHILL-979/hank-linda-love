// Test login in Chromium against a fake API only. No production requests.
// Run Vite with VITE_SUPABASE_URL=http://127.0.0.1:55439 and
// VITE_SUPABASE_PUBLISHABLE_KEY=local-test-key on port 4177 first.
import { test } from 'node:test'
import assert from 'node:assert/strict'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright-core')

const APP = 'http://127.0.0.1:4177'
const API = 'http://127.0.0.1:55439'
const users = {
  'a@example.test': { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', profile: 'user_a' },
  'b@example.test': { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', profile: 'user_b' },
  'c@example.test': { id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', profile: null },
}
for (const [email, user] of Object.entries(users)) {
  user.email = email
  user.aud = 'authenticated'
  user.role = 'authenticated'
  user.app_metadata = { provider: 'email', providers: ['email'] }
  user.user_metadata = {}
}
const b64 = (v) => Buffer.from(JSON.stringify(v)).toString('base64url')
const token = (user) => [b64({alg:'HS256',typ:'JWT'}), b64({sub:user.id,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600,aud:'authenticated'}), 'test'].join('.')
const session = (user) => ({access_token:token(user),refresh_token:'test-refresh-'+user.id,expires_in:3600,token_type:'bearer',user})
const fromToken = (header) => {
  try { return Object.values(users).find(u => u.id === JSON.parse(Buffer.from(header.split('.')[1],'base64url')).sub) } catch { return null }
}

test('browser login, both member identities, reload, sign-out, unlisted user and legacy URL', {timeout:90000}, async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless:true, args:['--no-sandbox'] })
  const ctx = await browser.newContext({ viewport:{width:390,height:844} })
  const contentRequests=[]
  const unexpected=[]
  await ctx.route('**/*', async route => {
    const req=route.request(), url=new URL(req.url())
    if (url.origin===APP) return route.continue()
    if (url.origin!==API) { unexpected.push(url.origin); return route.abort() }
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*','content-type':'application/json'}
    const reply=(json,status=200)=>route.fulfill({status,headers,body:JSON.stringify(json)})
    if(req.method()==='OPTIONS') return route.fulfill({status:204,headers})
    if(url.pathname==='/auth/v1/token') {
      const body=req.postDataJSON()
      const user=users[body.email]
      return user && body.password==='dummy-password' ? reply(session(user)) : reply({message:'Invalid login credentials'},400)
    }
    const user=fromToken(req.headers().authorization || '')
    if(url.pathname==='/auth/v1/user') return user ? reply(user) : reply({message:'invalid token'},401)
    if(url.pathname==='/auth/v1/logout') return reply({})
    if(url.pathname==='/rest/v1/couple_members') return reply(user?.profile ? [{profile_id:user.profile}] : [])
    if(url.pathname.startsWith('/rest/v1/')) {
      contentRequests.push({user:user?.id,path:url.pathname})
      return user?.profile ? route.fulfill({status:200,headers:{...headers,'content-range':'0-0/0'},body:'[]'}) : reply({message:'denied'},403)
    }
    return reply({})
  })
  const page=await ctx.newPage()
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  const login=async(email)=>{
    await page.getByLabel('邮箱').fill(email)
    await page.getByLabel('密码').fill('dummy-password')
    await page.getByRole('button',{name:'登录',exact:true}).click()
  }
  const openAccount=async(name)=>{
    await page.locator('.van-tabbar-item').nth(2).click()
    await page.locator('.profile-card').click()
    await page.getByText('当前账号：'+name,{exact:true}).waitFor()
  }
  const logout=async()=>{
    await page.getByText('退出登录 / 更换账号',{exact:true}).click()
    await page.getByRole('button',{name:'登录',exact:true}).waitFor()
  }
  try {
    await page.goto(APP+'/?user=hank')
    await page.getByRole('button',{name:'登录',exact:true}).waitFor()
    assert.equal(contentRequests.length,0,'private pages must not fetch before authentication')
    assert.equal(new URL(page.url()).searchParams.has('user'),false)
    await page.evaluate(()=>localStorage.setItem('my-space-identity','user_b'))
    await login('a@example.test')
    await page.locator('.van-tabbar-item').nth(2).waitFor()
    await openAccount('linda')
    await page.getByText('取消',{exact:true}).click()
    await page.reload()
    await page.locator('.van-tabbar-item').nth(2).waitFor()
    await openAccount('linda')
    await logout()
    await login('b@example.test')
    await page.locator('.van-tabbar-item').nth(2).waitFor()
    await openAccount('hank')
    await logout()
    const before=contentRequests.length
    await login('c@example.test')
    await page.getByRole('alert').getByText('该账号未被授权访问双人空间。').waitFor()
    assert.equal(contentRequests.length,before,'unlisted user must not load private tables')
    assert.equal(await page.locator('.app-shell').count(),0)
    assert.ok(contentRequests.some(r=>r.user===users['a@example.test'].id))
    assert.ok(contentRequests.some(r=>r.user===users['b@example.test'].id))
    assert.ok(contentRequests.every(r=>[users['a@example.test'].id,users['b@example.test'].id].includes(r.user)))
    assert.deepEqual(errors,[])
    assert.ok(!unexpected.some(origin=>origin.includes('supabase.co')), 'never contact production')
  } finally { await browser.close() }
})
