const db = require('../../utils/db')

function formatDate(iso) {
  const d = new Date(iso)
  const y = d.getFullYear()
  const m = `${d.getMonth() + 1}`.padStart(2, '0')
  const day = `${d.getDate()}`.padStart(2, '0')
  return `${y}-${m}-${day}`
}

Page({
  data: {
    list: []
  },

  async onShow() {
    await db.ensureUser()
    await this.refresh()
  },

  async refresh() {
    const mine = await db.getUserCoupons()
    const mineMap = new Map(mine.map((m) => [m.couponId, m]))

    const now = Date.now()
    const coupons = await db.getCoupons()
    const list = coupons.map((c) => {
      const state = mineMap.get(c.id)
      const expired = new Date(c.expireDate).getTime() <= now
      const used = state ? !!state.used : false
      const claimed = !!state

      let btnText = '领取'
      let btnDisabled = false
      if (expired) {
        btnText = '已过期'
        btnDisabled = true
      } else if (used) {
        btnText = '已使用'
        btnDisabled = true
      } else if (claimed) {
        btnText = '已领取'
        btnDisabled = true
      }

      return {
        ...c,
        expireText: formatDate(c.expireDate),
        btnText,
        btnDisabled
      }
    })

    this.setData({ list })
  },

  async onClaim(e) {
    const id = e.currentTarget.dataset.id
    try {
      const ok = await db.claimCoupon(id)
      if (ok) {
        wx.showToast({ title: '领取成功', icon: 'success' })
        await this.refresh()
      } else {
        wx.showToast({ title: '已领取', icon: 'none' })
      }
    } catch (err) {
      wx.showToast({ title: err.message || '领取失败', icon: 'none' })
    }
  }
})
