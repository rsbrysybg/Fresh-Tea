const STORAGE_USER_KEY = 'cloud_user'

function getCachedUser() {
  return wx.getStorageSync(STORAGE_USER_KEY) || null
}

function setCachedUser(user) {
  wx.setStorageSync(STORAGE_USER_KEY, user)
}

function normalizeId(doc) {
  if (!doc) return doc
  if (doc.id) return doc
  const { _id, ...rest } = doc
  return { id: _id, ...rest }
}

async function callApi(action, data = {}) {
  const res = await wx.cloud.callFunction({
    name: 'api',
    data: { action, ...data }
  })
  const r = res && res.result
  if (!r || r.ok === false) {
    throw new Error((r && r.error) || 'Cloud function error')
  }
  return r
}

async function resolveImageUrl(src) {
  if (!src) return ''
  if (typeof src !== 'string') return ''
  if (!src.startsWith('cloud://')) return src

  const res = await wx.cloud.getTempFileURL({ fileList: [src] })
  const file = res.fileList && res.fileList[0]
  return (file && file.tempFileURL) || ''
}

async function ensureUser() {
  const cached = getCachedUser()
  if (cached && cached.id) return cached
  const r = await callApi('initUser')
  setCachedUser(r.user)
  return r.user
}

async function initMockData() {
  await callApi('seedIfEmpty')
}

async function getCategories() {
  const db = wx.cloud.database()
  const res = await db.collection('tea_category').orderBy('sortOrder', 'asc').get()
  return (res.data || []).map(normalizeId)
}

async function getCoupons() {
  const db = wx.cloud.database()
  const res = await db.collection('tea_coupons').get()
  return (res.data || []).map(normalizeId)
}

async function getDrinks() {
  const db = wx.cloud.database()
  const res = await db.collection('tea_drinks').get()
  const list = (res.data || []).map(normalizeId)
  const urls = await Promise.all(list.map((d) => resolveImageUrl(d.image)))
  return list.map((d, i) => ({ ...d, imageUrl: urls[i] || d.image || '' }))
}

async function getUserCoupons() {
  const user = await ensureUser()
  return (user.coupons || []).map((c, idx) => ({ id: `${user.id}_${idx}`, ...c }))
}

async function claimCoupon(couponId) {
  const r = await callApi('claimCoupon', { couponId })
  if (r.user) setCachedUser(r.user)
  return !!r.claimed
}

async function getMyAvailableCoupons(originPrice) {
  const now = Date.now()
  const coupons = await getCoupons()
  const mine = await getUserCoupons()
  const mineSet = new Map(mine.map((m) => [m.couponId, m]))
  return coupons
    .map((c) => {
      const state = mineSet.get(c.id)
      return { ...c, claimed: !!state, used: state ? !!state.used : false }
    })
    .filter((c) => c.claimed && !c.used)
    .filter((c) => originPrice >= Number(c.minSpend || 0))
    .filter((c) => new Date(c.expireDate).getTime() > now)
    .sort((a, b) => Number(b.discountAmount || 0) - Number(a.discountAmount || 0))
}

async function listOrders() {
  const r = await callApi('listMyOrders')
  return r.orders || []
}

async function setOrderStatus(orderId, status) {
  await callApi('adminSetOrderStatus', { orderId, status })
}

async function createOrder(items, couponId) {
  const r = await callApi('createOrder', { items, couponId })
  if (r.user) setCachedUser(r.user)
  return r.order
}

async function upsertDrink(drink) {
  const r = await callApi('adminUpsertDrink', { drink })
  return r.drink
}

async function deleteDrink(drinkId) {
  await callApi('adminDeleteDrink', { drinkId })
}

function getHomeSwiper() {
  return [
    {
      id: 's1',
      title: '当季主打',
      image: 'https://images.unsplash.com/photo-1544145945-f90425340c7e?auto=format&fit=crop&w=1200&q=60'
    },
    {
      id: 's2',
      title: '新品推荐',
      image: 'https://images.unsplash.com/photo-1517701604599-bb29b565090c?auto=format&fit=crop&w=1200&q=60'
    },
    {
      id: 's3',
      title: '清新轻盈',
      image: 'https://images.unsplash.com/photo-1528823872057-9c018a7a7553?auto=format&fit=crop&w=1200&q=60'
    }
  ]
}

async function getSalesPieData() {
  const cats = await getCategories()
  const drinks = await getDrinks()
  const map = new Map(cats.map((c) => [c.id, 0]))
  for (const d of drinks) {
    map.set(d.categoryId, (map.get(d.categoryId) || 0) + (Number(d.monthlySales) || 0))
  }
  return cats.map((c) => ({ name: c.name, value: map.get(c.id) || 0 }))
}

async function getTodayStats() {
  const r = await callApi('todayStats')
  return r.stats
}

async function listTodayOrders() {
  const r = await callApi('listTodayOrders')
  return r.orders || []
}

async function resolveDrinkImages(drinks) {
  const urls = await Promise.all((drinks || []).map((d) => resolveImageUrl(d.image)))
  return (drinks || []).map((d, i) => ({ ...d, imageUrl: urls[i] || d.image || '' }))
}

module.exports = {
  ensureUser,
  initMockData,
  getCategories,
  getDrinks,
  upsertDrink,
  deleteDrink,
  getCoupons,
  getUserCoupons,
  claimCoupon,
  getMyAvailableCoupons,
  listOrders,
  setOrderStatus,
  createOrder,
  getHomeSwiper,
  getSalesPieData,
  getTodayStats,
  listTodayOrders,
  resolveImageUrl,
  resolveDrinkImages
}
