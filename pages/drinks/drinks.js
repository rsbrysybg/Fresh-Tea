const db = require('../../utils/db')

function keyFor(drinkId, toppings) {
  const tops = (toppings || []).map((t) => `${t.name}:${t.price}`).sort().join('|')
  return `${drinkId}__${tops}`
}

Page({
  data: {
    categories: [],
    drinks: [],
    activeCatId: '',
    filtered: [],

    cart: [],
    cartCount: 0,
    totalPrice: '0.00',
    appliedCouponId: null,
    couponText: '下单时自动匹配可用优惠券',

    popupVisible: false,
    popupDrink: { toppings: [] },
    selectedToppings: [],
    popupQty: 1,
    popupUnitPrice: 0
  },

  async onShow() {
    await db.ensureUser()

    const categories = await db.getCategories()
    const drinks = await db.getDrinks()
    const activeCatId = this.data.activeCatId || (categories[0] ? categories[0].id : '')

    this.setData({
      categories,
      drinks,
      activeCatId,
      filtered: drinks.filter((d) => d.categoryId === activeCatId)
    })

    this.recalc()
  },

  onCatTap(e) {
    const id = e.currentTarget.dataset.id
    this.setData({
      activeCatId: id,
      filtered: this.data.drinks.filter((d) => d.categoryId === id)
    })
  },

  openTopping(e) {
    const id = e.currentTarget.dataset.id
    const drink = this.data.drinks.find((d) => d.id === id)
    if (!drink) return

    const selectedToppings = (drink.toppings || []).map(() => false)

    this.setData({
      popupVisible: true,
      popupDrink: drink,
      selectedToppings,
      popupQty: 1
    })

    this.updatePopupPrice()
  },

  closePopup() {
    this.setData({ popupVisible: false })
  },

  toggleTopping(e) {
    const idx = e.currentTarget.dataset.index
    const next = this.data.selectedToppings.slice()
    next[idx] = !next[idx]
    this.setData({ selectedToppings: next })
    this.updatePopupPrice()
  },

  incQty() {
    this.setData({ popupQty: Math.min(99, this.data.popupQty + 1) })
  },

  decQty() {
    this.setData({ popupQty: Math.max(1, this.data.popupQty - 1) })
  },

  updatePopupPrice() {
    const drink = this.data.popupDrink
    const tops = (drink.toppings || []).filter((_, i) => this.data.selectedToppings[i])
    const unitPrice = tops.reduce((s, t) => s + (t.price || 0), drink.price || 0)
    this.setData({ popupUnitPrice: +unitPrice.toFixed(2) })
  },

  confirmAdd() {
    const drink = this.data.popupDrink
    const toppings = (drink.toppings || []).filter((_, i) => this.data.selectedToppings[i])
    const unitPrice = toppings.reduce((s, t) => s + (t.price || 0), drink.price || 0)

    const toppingsText = toppings.map((t) => t.name).join('、')
    const k = keyFor(drink.id, toppings)

    const cart = this.data.cart.slice()
    const existingIdx = cart.findIndex((c) => c.key === k)

    if (existingIdx >= 0) {
      cart[existingIdx] = { ...cart[existingIdx], quantity: cart[existingIdx].quantity + this.data.popupQty }
    } else {
      cart.push({
        key: k,
        drinkId: drink.id,
        name: drink.name,
        toppings,
        toppingsText,
        unitPrice: +unitPrice.toFixed(2),
        quantity: this.data.popupQty
      })
    }

    this.setData({ cart, popupVisible: false })
    this.recalc()
    wx.showToast({ title: '已加入', icon: 'success' })
  },

  recalc() {
    const cartCount = this.data.cart.reduce((s, it) => s + it.quantity, 0)
    const total = this.data.cart.reduce((s, it) => s + it.unitPrice * it.quantity, 0)
    this.setData({
      cartCount,
      totalPrice: total.toFixed(2),
      appliedCouponId: null,
      couponText: '下单时自动匹配可用优惠券'
    })
  },

  async checkout() {
    const originPrice = +this.data.totalPrice

    const usable = await db.getMyAvailableCoupons(originPrice)
    const items = this.data.cart.map((it) => ({
      drinkId: it.drinkId,
      name: it.name,
      toppings: it.toppings,
      toppingsText: it.toppingsText,
      unitPrice: it.unitPrice,
      quantity: it.quantity
    }))

    if (usable.length === 0) {
      try {
        const order = await db.createOrder(items, null)
        this.afterOrder(order)
      } catch (err) {
        wx.showToast({ title: err.message || '下单失败', icon: 'none' })
      }
      return
    }

    const itemList = ['不使用优惠券'].concat(usable.map((c) => `${c.title}（-¥${c.discountAmount}，满¥${c.minSpend}）`))

    wx.showActionSheet({
      itemList,
      success: async (res) => {
        const idx = res.tapIndex
        const couponId = idx === 0 ? null : usable[idx - 1].id
        try {
          const order = await db.createOrder(items, couponId)
          this.afterOrder(order)
        } catch (err) {
          wx.showToast({ title: err.message || '下单失败', icon: 'none' })
        }
      }
    })
  },

  afterOrder(order) {
    wx.showToast({ title: '下单成功', icon: 'success' })
    this.setData({ cart: [], cartCount: 0, totalPrice: '0.00', couponText: '下单时自动匹配可用优惠券' })
    setTimeout(() => {
      wx.switchTab({ url: '/pages/mine/mine' })
    }, 500)
  }
})
