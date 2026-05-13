const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()

const ADMIN_OPENIDS = []

function todayKey(date = new Date()) {
  const y = date.getFullYear()
  const m = `${date.getMonth() + 1}`.padStart(2, '0')
  const d = `${date.getDate()}`.padStart(2, '0')
  return `${y}-${m}-${d}`
}

async function getOrCreateUser(openid) {
  let res = await db.collection('user').where({ _openid: openid }).limit(1).get()
  if (res.data && res.data.length > 0) return res.data[0]

  res = await db.collection('user').where({ openid }).limit(1).get()
  if (res.data && res.data.length > 0) return res.data[0]

  const doc = {
    openid,
    isAdmin: ADMIN_OPENIDS.includes(openid),
    memberLevel: '银卡',
    points: 0,
    coupons: [],
    createdAt: db.serverDate()
  }
  const addRes = await db.collection('user').add({ data: doc })
  const created = await db.collection('user').doc(addRes._id).get()
  return created.data
}

function normalizeId(doc) {
  if (!doc) return doc
  const { _id, ...rest } = doc
  return { id: _id, ...rest }
}

async function seedIfEmpty() {
  const catCount = (await db.collection('tea_category').count()).total
  const couponCount = (await db.collection('tea_coupons').count()).total
  const drinkCount = (await db.collection('tea_drinks').count()).total

  const created = { categories: 0, coupons: 0, drinks: 0 }

  if (catCount === 0) {
    const cats = [
      { name: '芝士茗茶', sortOrder: 1 },
      { name: '当季鲜果', sortOrder: 2 },
      { name: '清爽轻乳', sortOrder: 3 },
      { name: '经典纯茶', sortOrder: 4 }
    ]
    for (const c of cats) await db.collection('tea_category').add({ data: c })
    created.categories = cats.length
  }

  if (couponCount === 0) {
    const t = new Date()
    const expire = new Date(t.getTime() + 1000 * 60 * 60 * 24 * 7)
    const cps = [
      { title: '新人立减 ¥5', discountAmount: 5, minSpend: 15, expireDate: expire.toISOString() },
      { title: '满 ¥30 减 ¥8', discountAmount: 8, minSpend: 30, expireDate: expire.toISOString() },
      { title: '满 ¥50 减 ¥15', discountAmount: 15, minSpend: 50, expireDate: expire.toISOString() }
    ]
    for (const c of cps) await db.collection('tea_coupons').add({ data: c })
    created.coupons = cps.length
  }

  if (drinkCount === 0) {
    const cats = (await db.collection('tea_category').get()).data
    const byName = new Map(cats.map((c) => [c.name, c._id]))

    const drinks = [
      {
        name: '芝士乌龙',
        price: 18,
        categoryId: byName.get('芝士茗茶') || '',
        toppings: [
          { name: '珍珠', price: 2 },
          { name: '椰果', price: 2 },
          { name: '脆啵啵', price: 3 }
        ],
        image: 'https://images.unsplash.com/photo-1528823872057-9c018a7a7553?auto=format&fit=crop&w=800&q=60',
        monthlySales: 820
      },
      {
        name: '杨枝甘露',
        price: 22,
        categoryId: byName.get('当季鲜果') || '',
        toppings: [
          { name: '西米', price: 2 },
          { name: '芒果丁', price: 3 },
          { name: '椰奶', price: 2 }
        ],
        image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?auto=format&fit=crop&w=800&q=60',
        monthlySales: 1060
      },
      {
        name: '青提冰茶',
        price: 19,
        categoryId: byName.get('当季鲜果') || '',
        toppings: [
          { name: '青提', price: 4 },
          { name: '冻冻', price: 3 }
        ],
        image: 'https://images.unsplash.com/photo-1558642452-9d2a7deb7f62?auto=format&fit=crop&w=800&q=60',
        monthlySales: 910
      },
      {
        name: '轻乳红茶',
        price: 16,
        categoryId: byName.get('清爽轻乳') || '',
        toppings: [
          { name: '燕麦奶', price: 3 },
          { name: '布丁', price: 3 }
        ],
        image: 'https://images.unsplash.com/photo-1544145945-f90425340c7e?auto=format&fit=crop&w=800&q=60',
        monthlySales: 650
      },
      {
        name: '茉莉绿茶',
        price: 12,
        categoryId: byName.get('经典纯茶') || '',
        toppings: [
          { name: '柠檬片', price: 2 },
          { name: '蜂蜜', price: 2 }
        ],
        image: 'https://images.unsplash.com/photo-1517701604599-bb29b565090c?auto=format&fit=crop&w=800&q=60',
        monthlySales: 540
      }
    ]

    for (const d of drinks) await db.collection('tea_drinks').add({ data: d })
    created.drinks = drinks.length
  }

  return created
}

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const action = event.action

  if (!action) return { ok: false, error: 'Missing action' }

  if (action === 'initUser') {
    const user = await getOrCreateUser(OPENID)
    return { ok: true, user: normalizeId(user) }
  }

  if (action === 'seedIfEmpty') {
    const user = await getOrCreateUser(OPENID)
    if (!user.isAdmin) return { ok: false, error: 'No permission' }
    const created = await seedIfEmpty()
    return { ok: true, created }
  }

  if (action === 'claimCoupon') {
    const couponId = event.couponId
    if (!couponId) return { ok: false, error: 'Missing couponId' }

    const coupon = await db.collection('tea_coupons').doc(couponId).get().catch(() => null)
    if (!coupon || !coupon.data) return { ok: false, error: 'Coupon not found' }

    const now = Date.now()
    if (new Date(coupon.data.expireDate).getTime() <= now) return { ok: false, error: 'Coupon expired' }

    const baseUser = await getOrCreateUser(OPENID)

    const trx = await db.startTransaction()
    try {
      const userGet = await trx.collection('user').doc(baseUser._id).get()
      const user = userGet.data || null
      if (!user) throw new Error('User not found')

      const coupons = user.coupons || []
      if (coupons.some((c) => c.couponId === couponId)) {
        await trx.commit()
        return { ok: true, claimed: false, user: normalizeId(user) }
      }

      const nextCoupons = coupons.concat([{ couponId, claimedAt: now, used: false }])
      await trx.collection('user').doc(baseUser._id).update({ data: { coupons: nextCoupons } })
      await trx.commit()

      const updated = await db.collection('user').doc(baseUser._id).get()
      return { ok: true, claimed: true, user: normalizeId(updated.data) }
    } catch (e) {
      await trx.rollback()
      return { ok: false, error: e.message || 'claim failed' }
    }
  }

  if (action === 'listMyOrders') {
    const user = await getOrCreateUser(OPENID)
    const res = await db.collection('tea_orders').where({ userId: user._id }).orderBy('createdAt', 'desc').get()
    return { ok: true, orders: (res.data || []).map(normalizeId) }
  }

  if (action === 'createOrder') {
    const items = event.items || []
    const couponId = event.couponId || null

    if (!Array.isArray(items) || items.length === 0) return { ok: false, error: 'Empty items' }

    const user = await getOrCreateUser(OPENID)

    const originPrice = items.reduce((sum, it) => sum + Number(it.unitPrice || 0) * Number(it.quantity || 0), 0)
    let discountAmount = 0

    let appliedCouponId = null
    let nextUserCoupons = user.coupons || []

    if (couponId) {
      const coupon = await db.collection('tea_coupons').doc(couponId).get().catch(() => null)
      const c = coupon && coupon.data

      const st = (user.coupons || []).find((x) => x.couponId === couponId)
      const ok =
        c &&
        st &&
        !st.used &&
        originPrice >= Number(c.minSpend || 0) &&
        new Date(c.expireDate).getTime() > Date.now()

      if (ok) {
        discountAmount = Math.min(Number(c.discountAmount || 0), originPrice)
        appliedCouponId = couponId
        nextUserCoupons = (user.coupons || []).map((x) =>
          x.couponId === couponId ? { ...x, used: true, usedAt: Date.now() } : x
        )
      }
    }

    const realPrice = Math.max(0, +(originPrice - discountAmount).toFixed(2))

    const trx = await db.startTransaction()
    try {
      if (appliedCouponId) {
        await trx.collection('user').doc(user._id).update({ data: { coupons: nextUserCoupons } })
      }

      const points = Number(user.points || 0) + Math.floor(realPrice)
      await trx.collection('user').doc(user._id).update({ data: { points } })

      const orderDoc = {
        openid: OPENID,
        userId: user._id,
        items,
        originPrice,
        couponId: appliedCouponId,
        discountAmount,
        realPrice,
        status: '制作中',
        createdAt: db.serverDate(),
        day: todayKey()
      }

      const addRes = await trx.collection('tea_orders').add({ data: orderDoc })
      await trx.commit()

      const order = await db.collection('tea_orders').doc(addRes._id).get()
      const updatedUser = await db.collection('user').doc(user._id).get()

      return { ok: true, order: normalizeId(order.data), user: normalizeId(updatedUser.data) }
    } catch (e) {
      await trx.rollback()
      return { ok: false, error: e.message || 'createOrder failed' }
    }
  }

  if (action === 'todayStats') {
    const user = await getOrCreateUser(OPENID)
    if (!user.isAdmin) return { ok: false, error: 'No permission' }

    const day = todayKey()
    const res = await db.collection('tea_orders').where({ day }).get()
    const orders = res.data || []
    const revenue = orders.reduce((sum, o) => sum + Number(o.realPrice || 0), 0)
    return { ok: true, stats: { day, revenue: +revenue.toFixed(2), orderCount: orders.length } }
  }

  if (action === 'listTodayOrders') {
    const user = await getOrCreateUser(OPENID)
    if (!user.isAdmin) return { ok: false, error: 'No permission' }

    const day = todayKey()
    const res = await db.collection('tea_orders').where({ day }).orderBy('createdAt', 'desc').get()
    return { ok: true, orders: (res.data || []).map(normalizeId) }
  }

  if (action === 'adminSetOrderStatus') {
    const user = await getOrCreateUser(OPENID)
    if (!user.isAdmin) return { ok: false, error: 'No permission' }

    const orderId = event.orderId
    const status = event.status
    if (!orderId || !status) return { ok: false, error: 'Missing orderId/status' }

    await db.collection('tea_orders').doc(orderId).update({ data: { status } })
    return { ok: true }
  }

  if (action === 'adminUpsertDrink') {
    const user = await getOrCreateUser(OPENID)
    if (!user.isAdmin) return { ok: false, error: 'No permission' }

    const drink = event.drink || null
    if (!drink) return { ok: false, error: 'Missing drink' }

    const id = drink.id || drink._id || null
    const data = {
      name: drink.name,
      price: Number(drink.price),
      categoryId: drink.categoryId || '',
      toppings: Array.isArray(drink.toppings) ? drink.toppings : [],
      image: drink.image || '',
      monthlySales: Number(drink.monthlySales) || 0
    }

    if (id) {
      await db.collection('tea_drinks').doc(id).update({ data })
      const updated = await db.collection('tea_drinks').doc(id).get()
      return { ok: true, drink: normalizeId(updated.data) }
    }

    const addRes = await db.collection('tea_drinks').add({ data })
    const created = await db.collection('tea_drinks').doc(addRes._id).get()
    return { ok: true, drink: normalizeId(created.data) }
  }

  if (action === 'adminDeleteDrink') {
    const user = await getOrCreateUser(OPENID)
    if (!user.isAdmin) return { ok: false, error: 'No permission' }

    const drinkId = event.drinkId
    if (!drinkId) return { ok: false, error: 'Missing drinkId' }

    await db.collection('tea_drinks').doc(drinkId).remove()
    return { ok: true }
  }

  return { ok: false, error: `Unknown action: ${action}` }
}
