const db = require('../../../utils/db')

function parseToppings(raw) {
  const txt = (raw || '').trim()
  if (!txt) return []
  return txt
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((item) => {
      const [name, priceStr] = item.split(':').map((x) => (x || '').trim())
      const price = Number(priceStr)
      return {
        name: name || '小料',
        price: Number.isFinite(price) ? price : 0
      }
    })
}

function toppingsToRaw(list) {
  return (list || []).map((t) => `${t.name}:${t.price}`).join(',')
}

Page({
  data: {
    user: { isAdmin: false },
    categories: [{ id: '', name: '未分类' }],
    drinks: [],

    formVisible: false,
    editingId: null,
    form: {
      name: '',
      price: '',
      monthlySales: '',
      categoryId: '',
      image: '',
      imageUrl: '',
      toppingsRaw: ''
    },
    formCatIndex: 0
  },

  async onShow() {
    const user = await db.ensureUser()
    if (!user.isAdmin) {
      wx.showToast({ title: '无权限', icon: 'none' })
      wx.switchTab({ url: '/pages/mine/mine' })
      return
    }

    let categories = await db.getCategories().catch(() => [])
    if (!categories || categories.length === 0) categories = [{ id: '', name: '未分类', sortOrder: 0 }]
    this.setData({ user, categories })
    await this.refreshList()
  },

  async refreshList() {
    const categories = this.data.categories
    const catMap = new Map(categories.map((c) => [c.id, c.name]))

    const drinksRaw = await db.getDrinks().catch(() => [])
    const drinks = drinksRaw.map((d) => ({
      ...d,
      categoryName: catMap.get(d.categoryId) || '未分类'
    }))

    this.setData({ drinks })
  },

  startCreate() {
    const categories = this.data.categories
    const formCatIndex = 0

    this.setData({
      formVisible: true,
      editingId: null,
      formCatIndex,
      form: {
        name: '',
        price: '',
        monthlySales: '',
        categoryId: categories[formCatIndex] ? categories[formCatIndex].id : '',
        image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?auto=format&fit=crop&w=800&q=60',
        imageUrl: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?auto=format&fit=crop&w=800&q=60',
        toppingsRaw: '珍珠:2,椰果:2'
      }
    })
  },

  async startEdit(e) {
    const id = e.currentTarget.dataset.id
    const drink = this.data.drinks.find((d) => d.id === id)
    if (!drink) return

    const categories = this.data.categories
    const formCatIndex = Math.max(0, categories.findIndex((c) => c.id === drink.categoryId))

    this.setData({
      formVisible: true,
      editingId: id,
      formCatIndex,
      form: {
        name: drink.name,
        price: `${drink.price}`,
        monthlySales: `${drink.monthlySales || 0}`,
        categoryId: drink.categoryId,
        image: drink.image,
        imageUrl: drink.imageUrl || drink.image,
        toppingsRaw: toppingsToRaw(drink.toppings)
      }
    })
  },

  cancel() {
    this.setData({ formVisible: false })
  },

  onInput(e) {
    const key = e.currentTarget.dataset.key
    const value = e.detail.value
    this.setData({ form: { ...this.data.form, [key]: value } })
  },

  onCatPick(e) {
    const idx = Number(e.detail.value)
    const cat = this.data.categories[idx]
    this.setData({
      formCatIndex: idx,
      form: { ...this.data.form, categoryId: cat ? cat.id : '' }
    })
  },

  setDemoImage() {
    this.setData({
      form: {
        ...this.data.form,
        image: 'https://images.unsplash.com/photo-1528823872057-9c018a7a7553?auto=format&fit=crop&w=800&q=60'
        ,
        imageUrl: 'https://images.unsplash.com/photo-1528823872057-9c018a7a7553?auto=format&fit=crop&w=800&q=60'
      }
    })
  },

  chooseImage() {
    wx.chooseImage({
      count: 1,
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: async (res) => {
        const temp = res.tempFilePaths && res.tempFilePaths[0]
        if (!temp) return

        try {
          const ext = temp.includes('.') ? temp.slice(temp.lastIndexOf('.')) : '.jpg'
          const cloudPath = `drink_images/${Date.now()}_${Math.random().toString(16).slice(2)}${ext}`
          const up = await wx.cloud.uploadFile({ cloudPath, filePath: temp })
          const fileID = up.fileID
          const url = await db.resolveImageUrl(fileID)
          this.setData({ form: { ...this.data.form, image: fileID, imageUrl: url } })
        } catch (e) {
          wx.showToast({ title: '上传失败', icon: 'none' })
        }
      }
    })
  },

  async save() {
    const f = this.data.form
    const name = (f.name || '').trim()
    const price = Number(f.price)

    if (!name) {
      wx.showToast({ title: '请输入名称', icon: 'none' })
      return
    }
    if (!Number.isFinite(price) || price <= 0) {
      wx.showToast({ title: '价格不合法', icon: 'none' })
      return
    }

    const drink = {
      id: this.data.editingId,
      name,
      price,
      monthlySales: Number(f.monthlySales) || 0,
      categoryId: f.categoryId,
      image: f.image,
      toppings: parseToppings(f.toppingsRaw)
    }

    try {
      await db.upsertDrink(drink)
      wx.showToast({ title: '已保存', icon: 'success' })
      this.setData({ formVisible: false })
      await this.refreshList()
    } catch (e) {
      wx.showToast({ title: e.message || '保存失败', icon: 'none' })
    }
  },

  remove(e) {
    const id = e.currentTarget.dataset.id
    wx.showModal({
      title: '确认删除',
      content: '删除后不可恢复',
      confirmText: '删除',
      confirmColor: '#ff6b6b',
      success: async (res) => {
        if (!res.confirm) return
        try {
          await db.deleteDrink(id)
          wx.showToast({ title: '已删除', icon: 'success' })
          await this.refreshList()
        } catch (e) {
          wx.showToast({ title: e.message || '删除失败', icon: 'none' })
        }
      }
    })
  },

  goStats() {
    wx.navigateBack()
  }
})
