const db = require('../../utils/db')

function pad(n) {
  return `${n}`.padStart(2, '0')
}

function toMillis(ts) {
  if (!ts) return Date.now()
  if (typeof ts === 'number') return ts
  if (typeof ts === 'string') {
    const t = Date.parse(ts)
    return Number.isFinite(t) ? t : Date.now()
  }
  if (typeof ts === 'object') {
    if (typeof ts.getTime === 'function') return ts.getTime()
    if (typeof ts.seconds === 'number') return ts.seconds * 1000
    if (typeof ts.$date === 'number') return ts.$date
  }
  return Date.now()
}

function formatTime(ts) {
  const d = new Date(toMillis(ts))
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

Page({
  data: {
    user: { memberLevel: '-', points: 0, isAdmin: false },
    couponCount: 0,
    orders: []
  },

  async onShow() {
    const user = await db.ensureUser()
    const coupons = await db.getUserCoupons()

    const orders = (await db.listOrders()).map((o) => {
      const items = (o.items || []).map((it) => ({
        ...it,
        key: `${it.drinkId}_${it.toppingsText || ''}`
      }))
      return {
        ...o,
        items,
        timeText: formatTime(o.createdAt)
      }
    })

    this.setData({
      user,
      couponCount: coupons.filter((c) => !c.used).length,
      orders
    })
  },

  goDrinks() {
    wx.switchTab({ url: '/pages/drinks/drinks' })
  },

  goCoupon() {
    wx.switchTab({ url: '/pages/coupon/coupon' })
  },

  goAdmin() {
    wx.navigateTo({ url: '/pages/admin/stats/stats' })
  }
})
