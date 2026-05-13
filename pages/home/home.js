const db = require('../../utils/db')
const pie = require('../../utils/pie')

Page({
  data: {
    user: { memberLevel: '-', points: 0 },
    swipers: [],
    pieData: [],
    colors: ['#19be6b', '#ffb000', '#ff6b6b', '#4c8bf5', '#8b5cf6', '#22c55e'],
    couponHint: ''
  },

  async onShow() {
    const user = await db.ensureUser()
    const swipers = db.getHomeSwiper()
    const pieData = await db.getSalesPieData()

    const mine = await db.getUserCoupons()
    const availableCount = mine.filter((c) => !c.used).length

    this.setData({
      user,
      swipers,
      pieData,
      couponHint: availableCount > 0 ? `你有 ${availableCount} 张未使用` : '先领券更划算'
    })

    pie.drawPie('salesPie', pieData, { size: 260, ringWidth: 60 })
  },

  async onReady() {
    const pieData = await db.getSalesPieData()
    pie.drawPie('salesPie', pieData, { size: 260, ringWidth: 60 })
  },

  goCoupon() {
    wx.switchTab({ url: '/pages/coupon/coupon' })
  },

  goDrinks() {
    wx.switchTab({ url: '/pages/drinks/drinks' })
  }
})
