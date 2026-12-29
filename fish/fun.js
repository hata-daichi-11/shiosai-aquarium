// お楽しみスポット：カップルシート（ホタテ貝の背もたれ）、撮影スポット（丸窓の額と大きな写真）、ガチャガチャ（いきものフィギュア）
// 形は build.js の箱・円柱・玉・輪の組み合わせ。絵（写真・文字）はキャンバスに描く。画像生成は使わず、写真は解説パネル用の実物スキャンの写真
import * as T from '../three.js'
import { FISH, MAMMAL } from './info.js'
import { FRONT } from '../layout.js'

const photoURL = new URL('../tank/photos/', import.meta.url)

// 写真のある種（tank/photos にある絵）
const PHOTOS = new Set('akaei akahata akashumoku axo_gold axo_leu axo_mel axo_wild barramundi beluga blueshark bluewhale buri dolphin fugu funa fusilier hammer hatatate hoshizame kasuzame katsuo kawamutsu kinchaku koi lionfish maguro matsukasa medaka mola mugitsuku nagasaki nanuka nekozame oikawa orca otter paradise parrot penguin sardine seal sealion shirozame sumitsuki tabira tobiei turtle uchiwa unagi wakin walrus whale yellowfin'.split(' '))
// ガチャの景品：解説パネルの写真があるいきもの。めずらしさ（★）は大きな生き物ほど高い
const RARE = { bluewhale: 3, whale: 3, orca: 3, mola: 2, manta: 2, beluga: 2, akashumoku: 2, hammer: 2, walrus: 2, otter: 2, axo_gold: 2, axo_mel: 2, turtle: 2, dolphin: 2, kasuzame: 2 }
export const PRIZES = (() => {
  const out = []
  for (const [k, v] of Object.entries(FISH)) if (PHOTOS.has(k)) out.push({ key: k, name: v[0], star: RARE[k] || 1 })
  for (const [k, v] of Object.entries(MAMMAL)) if (PHOTOS.has(k) && !out.some(p => p.key === k)) out.push({ key: k, name: v[0], star: RARE[k] || 2 })
  return out
})()
export const photoOf = key => new URL(key + '.jpg', photoURL).href

// 1回引く：★3 は 6%、★2 は 30%、残りが ★1
export function draw() {
  const r = Math.random(), star = r < .06 ? 3 : r < .36 ? 2 : 1
  const pool = PRIZES.filter(p => p.star === star)
  return (pool.length ? pool : PRIZES)[Math.floor(Math.random() * (pool.length || PRIZES.length))]
}

/* ---------- 絵 ---------- */
const TEX = new Map()
function canvasTex(key, w, h, paint) {
  if (TEX.has(key)) return TEX.get(key)
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 4
  const mat = new T.MeshBasicMaterial({ map: tx, toneMapped: false, transparent: true })
  paint(c.getContext('2d'), () => { tx.needsUpdate = true })
  tx.needsUpdate = true
  TEX.set(key, mat); return mat
}
const FONT = '"Hiragino Sans","Noto Sans JP","Yu Gothic",system-ui,sans-serif'

// 撮影スポットの大きな写真：深い青の海、上から差す光、丸窓の中に大きないきもの、下に館名
const SPOT = [['whale', 'ジンベエザメ'], ['orca', 'シャチ'], ['mola', 'マンボウ'], ['akashumoku', 'アカシュモクザメ'], ['beluga', 'ベルーガ']]
function spotMat(tone) {
  const [key, name] = SPOT[tone % SPOT.length]
  return canvasTex('spot' + tone, 1024, 880, (g, done) => {
    const W = 1024, H = 880
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#1f78b8'); bg.addColorStop(.55, '#0b3c6e'); bg.addColorStop(1, '#03152b')
    g.fillStyle = bg; g.fillRect(0, 0, W, H)
    g.globalCompositeOperation = 'lighter'
    for (let i = 0; i < 9; i++) {
      const x = 80 + i * 110 + Math.sin(i * 7.3) * 40, lg = g.createLinearGradient(0, 0, 0, H * .8)
      lg.addColorStop(0, 'rgba(190,235,255,.16)'); lg.addColorStop(1, 'rgba(190,235,255,0)')
      g.fillStyle = lg; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 40, 0); g.lineTo(x + 140, H * .8); g.lineTo(x - 60, H * .8); g.fill()
    }
    for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(220,245,255,${.08 + Math.random() * .25})`; g.beginPath(); g.arc(Math.random() * W, Math.random() * H * .85, 2 + Math.random() * 7, 0, 7); g.fill() }
    g.globalCompositeOperation = 'source-over'
    // 館名と撮影スポットの文字
    g.textAlign = 'center'; g.fillStyle = '#ffffff'
    g.font = `800 76px ${FONT}`; g.fillText('しおさい水族館', W / 2, H - 92)
    g.font = `600 30px ${FONT}`; g.fillStyle = '#bfe6ff'; g.fillText('SHIOSAI AQUARIUM  ·  PHOTO SPOT', W / 2, H - 44)
    // 丸窓の中の写真（あとから読み込む）
    const img = new Image(); img.crossOrigin = 'anonymous'
    img.onload = () => {
      const cx = W / 2, cy = 360, R = 300
      g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip()
      const s = Math.max(2 * R / img.width, 2 * R / img.height) * 1.12
      g.drawImage(img, cx - img.width * s / 2, cy - img.height * s / 2, img.width * s, img.height * s)
      const vg = g.createRadialGradient(cx, cy, R * .6, cx, cy, R); vg.addColorStop(0, 'rgba(0,10,30,0)'); vg.addColorStop(1, 'rgba(0,10,30,.55)')
      g.fillStyle = vg; g.fillRect(cx - R, cy - R, 2 * R, 2 * R); g.restore()
      g.font = `700 34px ${FONT}`; g.fillStyle = '#ffe9a8'; g.fillText(name, cx, cy + R - 26)
      done()
    }
    img.src = photoOf(key)
  })
}
// 床の「ここで撮影」の印：足あとふたつ
function floorMat() {
  return canvasTex('floor', 512, 256, g => {
    g.fillStyle = 'rgba(255,255,255,0)'; g.clearRect(0, 0, 512, 256)
    g.strokeStyle = 'rgba(255,214,120,.9)'; g.lineWidth = 8; g.setLineDash([22, 14]); g.beginPath(); g.roundRect(14, 14, 484, 228, 40); g.stroke(); g.setLineDash([])
    g.fillStyle = 'rgba(255,220,140,.92)'
    for (const [x, r] of [[205, -.12], [307, .12]]) {
      g.save(); g.translate(x, 150); g.rotate(r)
      g.beginPath(); g.ellipse(0, 10, 26, 44, 0, 0, 7); g.fill()
      for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(-20 + i * 10, -44 - Math.abs(i - 2) * -3, 6 - Math.abs(i - 2), 0, 7); g.fill() }
      g.restore()
    }
    g.font = `800 40px ${FONT}`; g.textAlign = 'center'; g.fillText('PHOTO SPOT', 256, 70)
  })
}
// ガチャの台の札：シリーズ名と値段
const SERIES = [['サメ', '#c8332c'], ['海獣', '#2468c0'], ['深海と回遊魚', '#d7a21c'], ['ウーパールーパー', '#2c9a62'], ['クラゲとエイ', '#c94f8f']]
function labelMat(i) {
  const [name, col] = SERIES[i % SERIES.length]
  return canvasTex('gacha' + i, 512, 300, g => {
    g.fillStyle = '#fbf7ee'; g.beginPath(); g.roundRect(6, 6, 500, 288, 28); g.fill()
    g.fillStyle = col; g.beginPath(); g.roundRect(6, 6, 500, 96, [28, 28, 0, 0]); g.fill()
    g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = `800 52px ${FONT}`; g.fillText('いきもの', 256, 74)
    g.fillStyle = '#1a2430'; g.font = `800 ${name.length > 6 ? 50 : 66}px ${FONT}`; g.fillText(name, 256, 186)
    g.fillStyle = col; g.font = `700 40px ${FONT}`; g.fillText('1回 300円', 256, 258)
  })
}
const banner = () => canvasTex('banner', 1024, 160, g => {
  const bg = g.createLinearGradient(0, 0, 1024, 0); bg.addColorStop(0, '#ff8a3d'); bg.addColorStop(.5, '#ff5a7a'); bg.addColorStop(1, '#7a6cff')
  g.fillStyle = bg; g.beginPath(); g.roundRect(4, 4, 1016, 152, 40); g.fill()
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `900 92px ${FONT}`; g.fillText('ガチャガチャ', 512, 112)
})
const plaque = () => canvasTex('couple', 512, 160, g => {
  g.fillStyle = '#f7efe6'; g.beginPath(); g.roundRect(4, 4, 504, 152, 30); g.fill()
  g.fillStyle = '#c9637a'; g.textAlign = 'center'; g.font = `800 56px ${FONT}`; g.fillText('♡ ふたりの席', 256, 78)
  g.fillStyle = '#7a5a4e'; g.font = `600 30px ${FONT}`; g.fillText('PAIR SEAT', 256, 126)
})

/* ---------- 形 ---------- */
// b：build.js の Museum、o：アイテム。正面 F に向けて、u（横）・v（前）の向きで部品を置く
export function drawFun(b, o) {
  const [fx, fz] = FRONT[o.rot], yaw = Math.atan2(fx, fz), X = o.x + o.w / 2, Z = o.z + o.d / 2
  const at = (u, v) => [X + u * fz + v * fx, Z - u * fx + v * fz]
  const P = (u, y, v, w, h, d, col, mat = 'stone', shape = 'cube', tilt = 0, rx = 0) => { const [x, z] = at(u, v); b.put(x, y, z, w, h, d, col, mat, b.core, yaw, shape, rx, tilt) }
  const G = (mat, u, y, v, w, h, rx = 0) => { const [x, z] = at(u, v); return b.graphic(mat, x, y, z, w, h, yaw, b.core, rx) }
  if (o.kind === 'couple') {
    // 台と座面
    P(0, .2, .05, 1.74, .4, .66, 0xf3ece2)
    P(0, .03, .05, 1.82, .06, .74, 0x9a8a7c)
    P(0, .46, .08, 1.62, .13, .58, 0xe4848c)
    for (const s of [-1, 1]) P(s * .4, .53, .08, .74, .05, .52, 0xec9aa0)
    // ホタテ貝の背もたれ：根元から扇形に広がる肋（ろく）と、ふちの丸み
    const n = 11, R = 1.02, y0 = .5, v0 = -.3
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1) - .5) * 2.5, len = R * (.92 + .08 * Math.cos(a * 2))
      const col = i % 2 ? 0xf6e7da : 0xefd3c4
      P(Math.sin(a) * len / 2, y0 + Math.cos(a) * len / 2, v0 - (i % 2) * .02, .25, len, .09, col, 'stone', 'cube', -a)
      P(Math.sin(a) * len, y0 + Math.cos(a) * len, v0 - (i % 2) * .02, .22, .22, .1, col, 'stone', 'ball')
    }
    P(0, y0, v0 + .02, .34, .3, .16, 0xe9c9b8, 'stone', 'ball')
    // 足もとのやわらかな灯り
    P(0, .075, .4, 1.5, .02, .03, 0xffc2cf, 'lit')
    G(plaque(), 0, .23, .39, .5, .156)
  } else if (o.kind === 'photo') {
    // 壁ぎわの額：濃紺の板に大きな写真、真鍮の丸窓の枠とリベット、上に照明
    P(0, 1.36, -.42, 2.98, 2.72, .12, 0x0c1e30, 'steel')
    G(spotMat(o.tone || 0), 0, 1.42, -.355, 2.76, 2.37)
    const cy = 1.42 + (440 - 360) / 880 * 2.37
    P(0, cy, -.32, 1.62, 1.62, .14, 0xc8a05a, 'steel', 'ring')
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; P(Math.cos(a) * .81, cy + Math.sin(a) * .81, -.27, .06, .06, .06, 0xe2c37e, 'steel', 'ball') }
    for (const s of [-1, 1]) {
      P(s * 1.05, 2.78, -.18, .07, .07, .42, 0x1c2b38, 'steel')
      P(s * 1.05, 2.74, .04, .16, .1, .1, 0x1c2b38, 'steel')
      P(s * 1.05, 2.69, .04, .12, .012, .07, 0xfff0cc, 'lit')
    }
    // 床の撮影位置
    G(floorMat(), 0, .006, 1.9, 1.5, .75, -Math.PI / 2)
  } else if (o.kind === 'gacha') {
    // 5台並びの機械：色ちがいの台、透明な丸い窓にカプセル、回すつまみ、取り出し口
    const cols = [0xd8443c, 0x2f7fd8, 0xf2c230, 0x3cb878, 0xe86aa6]
    const caps = [0xff5a5a, 0x5ab0ff, 0xffe066, 0x7ee28a, 0xff9ad0, 0xffffff, 0xffa040, 0xb48cff]
    const n = 5, step = (o.w > o.d ? o.w : o.d) / n
    for (let i = 0; i < n; i++) {
      const u = (i - (n - 1) / 2) * step, c = cols[i]
      P(u, .44, 0, .62, .88, .58, c, 'steel')
      P(u, .89, 0, .64, .03, .6, 0xe9eef2, 'steel')
      P(u, .62, .3, .5, .3, .02, 0xffffff, 'stone')
      G(labelMat(i), u, .62, .312, .48, .28)
      P(u, .3, .3, .18, .18, .06, 0x1d1f24, 'steel', 'cyl', 0, Math.PI / 2)
      P(u, .3, .34, .2, .04, .05, 0xdfe5ea, 'steel')
      P(u, .1, .27, .26, .13, .08, 0x23272e, 'steel')
      // カプセル（窓の中）
      for (let j = 0; j < 16; j++) {
        const s = Math.sin(i * 31.7 + j * 12.9), t = Math.sin(i * 17.3 + j * 7.7)
        P(u + s * .2, .99 + ((j * 5) % 7) / 7 * .32, t * .16, .12, .12, .12, caps[(i * 3 + j) % caps.length], 'stone', 'ball')
      }
      P(u, 1.14, 0, .58, .5, .52, 0xffffff, 'glass')
      P(u, 1.43, 0, .64, .08, .58, c, 'steel')
      P(u, 1.5, 0, .3, .06, .3, 0xe9eef2, 'steel', 'cyl')
    }
    G(banner(), 0, 1.86, .02, Math.min(3.4, step * n - .2), .53)
    P(0, 1.86, -.04, Math.min(3.5, step * n - .1), .6, .06, 0x172430, 'steel')
  }
}
