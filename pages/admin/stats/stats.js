const db = require('../../../utils/db')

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
    user: { isAdmin: false },
    stats: { day: '-', revenue: '0.00', orderCount: 0 },
    orders: []
  },

  async onShow() {
    const user = await db.ensureUser()
    if (!user.isAdmin) {
      wx.showToast({ title: '无权限', icon: 'none' })
      wx.switchTab({ url: '/pages/mine/mine' })
      return
    }

    this.setData({ user })
    await this.refresh()
  },

  async refresh() {
    const stats = await db.getTodayStats()
    const list = await db.listTodayOrders()
    const orders = (list || []).map((o) => ({
      ...o,
      timeText: formatTime(o.createdAt),
      items: (o.items || []).map((it) => ({
        ...it,
        key: `${it.drinkId}_${it.toppingsText || ''}`
      }))
    }))

    this.setData({ stats, orders })
  },

  async markDone(e) {
    const id = e.currentTarget.dataset.id
    await db.setOrderStatus(id, '已完成')
    await this.refresh()
  },

  async markMaking(e) {
    const id = e.currentTarget.dataset.id
    await db.setOrderStatus(id, '制作中')
    await this.refresh()
  },

  goDrinkCrud() {
    wx.navigateTo({ url: '/pages/admin/drink-crud/drink-crud' })
  }
})
