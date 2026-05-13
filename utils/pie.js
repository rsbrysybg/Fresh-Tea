function drawPie(canvasId, data, options = {}) {
  const {
    size = 260,
    colors = ['#19be6b', '#ffb000', '#ff6b6b', '#4c8bf5', '#8b5cf6', '#22c55e'],
    ringWidth = 0
  } = options

  const total = data.reduce((s, d) => s + (d.value || 0), 0) || 1
  const ctx = wx.createCanvasContext(canvasId)

  const cx = size / 2
  const cy = size / 2
  const r = size / 2

  let start = -Math.PI / 2
  data.forEach((d, i) => {
    const val = d.value || 0
    const angle = (val / total) * Math.PI * 2
    const end = start + angle
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.arc(cx, cy, r, start, end)
    ctx.closePath()
    ctx.setFillStyle(colors[i % colors.length])
    ctx.fill()
    start = end
  })

  if (ringWidth > 0) {
    ctx.beginPath()
    ctx.arc(cx, cy, r - ringWidth, 0, Math.PI * 2)
    ctx.setFillStyle('#ffffff')
    ctx.fill()
  }

  ctx.draw()
}

module.exports = { drawPie }
