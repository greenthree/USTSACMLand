/**
 * USTS ACM Land — Zero-Dependency 3D Cinematic Soft-Renderer Engine
 * - Full orthogonal camera matrix with Roll, Dynamic FOV & Mouse Parallax
 * - 14-Keyframe Catmull-Rom Spline Camera Choreography over p in [0, 1]
 * - 18-Node Verlet Ribbon, Satin Pear Balloons, Live Monitor & 320-Balloon Swarm
 */

const TAU = Math.PI * 2
const DEG = Math.PI / 180

const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const invLerp = (a: number, b: number, v: number) => clamp((v - a) / (b - a), 0, 1)
const smoothstep = (a: number, b: number, x: number) => {
  const t = invLerp(a, b, x)
  return t * t * (3 - 2 * t)
}
const smootherstep = (a: number, b: number, x: number) => {
  const t = invLerp(a, b, x)
  return t * t * t * (t * (t * 6 - 15) + 10)
}
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) * 0.5)

type RGB = [number, number, number]
type Vec3 = [number, number, number]

interface ProjectedPoint {
  x: number
  y: number
  z: number
  s: number
  ok: boolean
}

interface CameraKeyframe {
  p: number
  ex: number
  ey: number
  ez: number
  tx: number
  ty: number
  tz: number
  fov: number
  roll: number
}

interface Star {
  x: number
  y: number
  z: number
  size: number
  phase: number
  bright: boolean
}

interface NeighborDesk {
  x: number
  z: number
  balloon: {
    dx: number
    y: number
    dz: number
    colorIdx: number
    phase: number
  } | null
}

interface SwarmBalloon {
  colorIdx: number
  theta: number
  radius: number
  startY: number
  stormY: number
  stormR: number
  ustsR: number
  phase: number
  freq: number
  stagger: number
  cp1x: number
  cp1y: number
  cp1z: number
  cp2x: number
  cp2y: number
  cp2z: number
  tx: number
  ty: number
  tz: number
  sx: number
  sy: number
  sz: number
  pr: number
  ribbonAlpha: number
  tilt: number
  visible: boolean
}

interface CelebBalloon {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  colorIdx: number
  age: number
  life: number
  radius: number
  phase: number
}

interface ConfettiPiece {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  color: string
  size: number
  rot: number
  vrot: number
  age: number
  life: number
}

interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
}

export interface StageTelemetry {
  p: number
  act: number
  fovDeg: number
  rollDeg: number
  depth: number
}

export interface StageCallbacks {
  onActChange?: (act: number) => void
  onTelemetry?: (telemetry: StageTelemetry) => void
  onRoamChange?: (active: boolean) => void
}

export const ACT_RANGES: readonly [number, number, number][] = [
  [0.0, 0.13, 0.0], // Act 00: Hero
  [0.13, 0.29, 0.2], // Act 01: About
  [0.29, 0.46, 0.39], // Act 02: Contests
  [0.46, 0.61, 0.55], // Act 03: Online Contests
  [0.61, 0.74, 0.68], // Act 04: Resources
  [0.74, 0.87, 0.81], // Act 05: Training Records
  [0.87, 1.01, 0.99], // Act 06: Join Us
] as const

const HERO_COLOR = '#3E9175'
const SATIN_PALETTE = [
  '#3E9175', // AC Verdigris
  '#2C6B74', // Deep Ocean Teal
  '#C5A87D', // Warm Titanium Gold
  '#DCE0E6', // Ivory Silk
  '#6482A0', // Mist Blue
  '#9A4B52', // Dark Crimson
  '#64B99B', // Light Verdigris
  '#8A92A0', // Cool Satin Silver
]

const CAM_KEYS: readonly CameraKeyframe[] = [
  { p: 0.0, ex: -1.6, ey: 22.8, ez: 8.2, tx: 1.4, ty: 21.0, tz: 0.2, fov: 40, roll: 0.0 },
  { p: 0.05, ex: -0.4, ey: 21.2, ez: 7.6, tx: 1.8, ty: 19.6, tz: 0.0, fov: 41, roll: 1.2 },
  { p: 0.09, ex: 5.8, ey: 13.8, ez: 4.4, tx: 1.1, ty: 11.4, tz: 0.1, fov: 46, roll: 3.8 },
  { p: 0.13, ex: 4.4, ey: 5.2, ez: 5.6, tx: 0.6, ty: 3.8, tz: -0.1, fov: 48, roll: 2.2 },
  { p: 0.18, ex: 2.1, ey: 1.55, ez: 4.35, tx: 0.72, ty: 1.72, tz: -0.2, fov: 40, roll: 0.0 },
  { p: 0.22, ex: 1.45, ey: 1.62, ez: 4.15, tx: 0.85, ty: 1.78, tz: -0.2, fov: 38, roll: 0.0 },
  { p: 0.29, ex: -0.6, ey: 3.6, ez: 6.4, tx: 0.2, ty: 2.3, tz: -0.2, fov: 44, roll: -1.2 },
  { p: 0.37, ex: -4.2, ey: 11.4, ez: 19.8, tx: -1.2, ty: 7.4, tz: 0.0, fov: 48, roll: -2.5 },
  { p: 0.46, ex: -3.2, ey: 10.6, ez: 21.2, tx: -1.6, ty: 7.6, tz: 0.0, fov: 50, roll: 0.0 },
  { p: 0.54, ex: 3.8, ey: 7.2, ez: 17.6, tx: 1.6, ty: 6.2, tz: 0.0, fov: 47, roll: 3.0 },
  { p: 0.61, ex: 2.8, ey: 6.8, ez: 18.2, tx: 1.8, ty: 6.2, tz: 0.0, fov: 46, roll: 0.0 },
  { p: 0.68, ex: -3.6, ey: 5.4, ez: 17.4, tx: 0.6, ty: 7.8, tz: 0.0, fov: 50, roll: -2.0 },
  { p: 0.8, ex: 2.4, ey: 11.4, ez: 15.8, tx: -0.4, ty: 9.8, tz: -2.0, fov: 64, roll: 4.5 },
  { p: 0.87, ex: -2.0, ey: 9.2, ez: 24.0, tx: 0.0, ty: 6.6, tz: 0.0, fov: 56, roll: -3.5 },
  { p: 1.0, ex: 0.0, ey: 4.4, ez: 34.5, tx: 0.0, ty: 4.1, tz: 0.0, fov: 45, roll: 0.0 },
]

function hexToRgb(hex: string): RGB {
  const n = Number.parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function shadeRgb(rgb: RGB, f: number): RGB {
  return [
    clamp(Math.round(rgb[0] * f), 0, 255),
    clamp(Math.round(rgb[1] * f), 0, 255),
    clamp(Math.round(rgb[2] * f), 0, 255),
  ]
}

function mixRgb(a: RGB, b: RGB, t: number): RGB {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ]
}

function rgba(rgb: RGB, a: number): string {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${clamp(a, 0, 1).toFixed(3)})`
}

function catmull1D(v0: number, v1: number, v2: number, v3: number, u: number): number {
  const u2 = u * u
  const u3 = u2 * u
  return (
    0.5 *
    (2 * v1 +
      (-v0 + v2) * u +
      (2 * v0 - 5 * v1 + 4 * v2 - v3) * u2 +
      (-v0 + 3 * v1 - 3 * v2 + v3) * u3)
  )
}

function renderSatinBalloon(
  g: CanvasRenderingContext2D,
  R: number,
  hexColor: string,
  sx = 1,
  sy = 1,
) {
  const rgb = hexToRgb(hexColor)
  const hi = mixRgb(rgb, [246, 248, 250], 0.48)
  const shadow = shadeRgb(rgb, 0.42)
  const core = shadeRgb(rgb, 0.19)
  const rim = mixRgb(rgb, [236, 238, 242], 0.4)

  g.save()
  g.scale(sx, sy)

  const knotY = R * 1.19
  g.beginPath()
  g.moveTo(-R * 0.072, knotY - R * 0.04)
  g.lineTo(-R * 0.12, knotY + R * 0.095)
  g.quadraticCurveTo(0, knotY + R * 0.13, R * 0.12, knotY + R * 0.095)
  g.lineTo(R * 0.072, knotY - R * 0.04)
  g.closePath()
  g.fillStyle = rgba(shadow, 0.96)
  g.fill()

  const tracePear = () => {
    g.beginPath()
    g.moveTo(0, -R * 1.07)
    g.bezierCurveTo(R * 0.65, -R * 1.07, R * 1.02, -R * 0.56, R * 0.97, -R * 0.06)
    g.bezierCurveTo(R * 0.92, R * 0.44, R * 0.45, R * 0.92, R * 0.072, R * 1.18)
    g.quadraticCurveTo(0, R * 1.21, -R * 0.072, R * 1.18)
    g.bezierCurveTo(-R * 0.45, R * 0.92, -R * 0.92, R * 0.44, -R * 0.97, -R * 0.06)
    g.bezierCurveTo(-R * 1.02, -R * 0.56, -R * 0.65, -R * 1.07, 0, -R * 1.07)
    g.closePath()
  }

  tracePear()
  const bodyGrad = g.createRadialGradient(
    -R * 0.34,
    -R * 0.42,
    R * 0.08,
    -R * 0.06,
    -R * 0.05,
    R * 1.42,
  )
  bodyGrad.addColorStop(0.0, rgba(hi, 1))
  bodyGrad.addColorStop(0.3, rgba(rgb, 1))
  bodyGrad.addColorStop(0.74, rgba(shadow, 1))
  bodyGrad.addColorStop(1.0, rgba(core, 1))
  g.fillStyle = bodyGrad
  g.fill()

  g.save()
  tracePear()
  g.clip()

  const rimGrad = g.createRadialGradient(R * 0.56, R * 0.46, R * 0.06, R * 0.46, R * 0.36, R * 0.92)
  rimGrad.addColorStop(0.0, rgba(rim, 0.36))
  rimGrad.addColorStop(0.6, rgba(rim, 0.08))
  rimGrad.addColorStop(1.0, rgba(rim, 0))
  g.fillStyle = rimGrad
  g.fillRect(-R * 1.2, -R * 1.3, R * 2.4, R * 2.6)

  g.beginPath()
  g.moveTo(-R * 0.54, -R * 0.2)
  g.bezierCurveTo(-R * 0.65, -R * 0.58, -R * 0.34, -R * 0.86, -R * 0.1, -R * 0.82)
  g.bezierCurveTo(-R * 0.26, -R * 0.68, -R * 0.44, -R * 0.45, -R * 0.42, -R * 0.16)
  g.closePath()
  const specGrad = g.createLinearGradient(-R * 0.56, -R * 0.84, -R * 0.4, -R * 0.14)
  specGrad.addColorStop(0.0, 'rgba(240,244,248,0.62)')
  specGrad.addColorStop(0.65, 'rgba(240,244,248,0.24)')
  specGrad.addColorStop(1.0, 'rgba(240,244,248,0.03)')
  g.fillStyle = specGrad
  g.fill()

  tracePear()
  g.strokeStyle = 'rgba(236,238,242,0.16)'
  g.lineWidth = Math.max(1, R * 0.024)
  g.stroke()

  g.restore()
  g.restore()
}

export class HomeCinematicStage {
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private readonly callbacks: StageCallbacks
  private reducedMotion: boolean

  private viewW = 1280
  private viewH = 720
  private dpr = 1

  private rafId = 0
  private disposed = false
  private running = false
  private lastNow = 0
  private elapsed = 0

  private targetP = 0
  private p = 0
  private activeAct = 0
  private autoRoam = false
  private lastAutoY = 0

  private hoveredContest = -1
  private hoveredPlat = -1

  private mouseX = 0
  private mouseY = 0
  private smx = 0
  private smy = 0
  private ptrX = -9999
  private ptrY = -9999
  private heroSX = -9999
  private heroSY = -9999
  private heroSR = 0
  private squish = 0
  private squishV = 0

  private rngSeed = 20261201

  private readonly cam = {
    pos: [0, 22, 8] as Vec3,
    target: [0, 21, 0] as Vec3,
    fovDeg: 40,
    rollDeg: 0,
    near: 0.25,
    rx: 1,
    ry: 0,
    rz: 0,
    ux: 0,
    uy: 1,
    uz: 0,
    fx: 0,
    fy: 0,
    fz: -1,
    focal: 600,
    cx: 500,
    cy: 400,
  }

  private readonly P0: ProjectedPoint = { x: 0, y: 0, z: 0, s: 0, ok: false }
  private readonly P1: ProjectedPoint = { x: 0, y: 0, z: 0, s: 0, ok: false }
  private readonly P2: ProjectedPoint = { x: 0, y: 0, z: 0, s: 0, ok: false }
  private readonly P3: ProjectedPoint = { x: 0, y: 0, z: 0, s: 0, ok: false }

  private readonly SPR_W = 144
  private readonly SPR_H = 180
  private readonly SPR_R = 54
  private readonly SPR_CX = 72
  private readonly SPR_CY = 82.8
  private readonly balloonSprites: HTMLCanvasElement[]

  private readonly monCanvas: HTMLCanvasElement
  private readonly monCtx: CanvasRenderingContext2D | null
  private lastMonKey = ''
  private readonly placardCanvas: HTMLCanvasElement

  private readonly STAR_COUNT = 380
  private readonly stars: Star[]
  private readonly DESK_CLIP: Vec3 = [0.95, 0.9, -0.24]
  private readonly HERO_DOCK: Vec3 = [0.95, 2.48, -0.24]
  private readonly heroCurvePts: Vec3[]
  private readonly heroPos: Vec3 = [2.2, 21.4, 0.3]
  private readonly RIBBON_N = 18
  private readonly ribCurr: Vec3[] = []
  private readonly ribPrev: Vec3[] = []
  private ribInit = false
  private readonly heroSparks: Spark[] = []
  private readonly venueNeighbors: NeighborDesk[] = []

  private readonly SWARM_COUNT = 320
  private readonly swarm: SwarmBalloon[] = []
  private readonly swarmOrder: Int32Array
  private readonly celebBalloons: CelebBalloon[] = []
  private readonly confetti: ConfettiPiece[] = []

  private scrollTrackEl: HTMLElement | null = null

  constructor(
    canvas: HTMLCanvasElement,
    options: {
      reducedMotion: boolean
      scrollTrackEl?: HTMLElement | null
      callbacks?: StageCallbacks
    },
  ) {
    const context = canvas.getContext('2d', { alpha: false })
    if (!context) {
      throw new Error('2D canvas context is unavailable')
    }
    this.canvas = canvas
    this.ctx = context
    this.reducedMotion = options.reducedMotion
    this.scrollTrackEl = options.scrollTrackEl ?? null
    this.callbacks = options.callbacks ?? {}

    this.balloonSprites = SATIN_PALETTE.map((hex) => {
      const oc = document.createElement('canvas')
      oc.width = this.SPR_W
      oc.height = this.SPR_H
      const g = oc.getContext('2d')
      if (g) {
        g.translate(this.SPR_CX, this.SPR_CY)
        renderSatinBalloon(g, this.SPR_R, hex, 1, 1)
      }
      return oc
    })

    this.monCanvas = document.createElement('canvas')
    this.monCanvas.width = 480
    this.monCanvas.height = 270
    this.monCtx = this.monCanvas.getContext('2d')

    this.placardCanvas = document.createElement('canvas')
    this.placardCanvas.width = 360
    this.placardCanvas.height = 112
    const pg = this.placardCanvas.getContext('2d')
    if (pg) {
      pg.fillStyle = '#121417'
      pg.fillRect(0, 0, 360, 112)
      pg.fillStyle = '#3E9175'
      pg.fillRect(0, 0, 360, 6)
      pg.strokeStyle = 'rgba(236,238,242,0.22)'
      pg.lineWidth = 2
      pg.strokeRect(2, 2, 356, 108)
      pg.fillStyle = '#949BA8'
      pg.font = '500 15px ui-monospace, Consolas, monospace'
      pg.fillText('ACM CONTEST STATION', 20, 38)
      pg.fillStyle = '#ECEEF2'
      pg.font = '700 34px ui-monospace, Consolas, monospace'
      pg.fillText('USTS · SEAT #042', 18, 86)
    }

    this.stars = Array.from({ length: this.STAR_COUNT }, () => ({
      x: (this.rnd() - 0.5) * 165,
      y: this.rnd() * 90 - 10,
      z: (this.rnd() - 0.5) * 150 - 10,
      size: 0.6 + this.rnd() * 1.45,
      phase: this.rnd() * TAU,
      bright: this.rnd() > 0.72,
    }))

    this.heroCurvePts = [
      [2.2, 21.4, 0.3],
      [-0.2, 16.5, -0.8],
      [2.6, 11.0, 0.5],
      [0.4, 5.8, -0.3],
      [...this.HERO_DOCK],
    ]

    for (let i = 0; i < this.RIBBON_N; i++) {
      this.ribCurr.push([2.2, 20.2 - i * 0.13, 0.3])
      this.ribPrev.push([2.2, 20.2 - i * 0.13, 0.3])
    }

    for (let gx = -3; gx <= 4; gx++) {
      for (let gz = -4; gz <= 2; gz++) {
        if (gx === 0 && gz === 0) continue
        if (Math.abs(gx) <= 1 && gz >= 1) continue
        this.venueNeighbors.push({
          x: gx * 4.7,
          z: gz * 4.0,
          balloon:
            this.rnd() < 0.36
              ? {
                  dx: 0.7 + (this.rnd() - 0.5) * 0.35,
                  y: 2.05 + this.rnd() * 0.65,
                  dz: -0.2 + (this.rnd() - 0.5) * 0.28,
                  colorIdx: Math.floor(this.rnd() * SATIN_PALETTE.length),
                  phase: this.rnd() * TAU,
                }
              : null,
        })
      }
    }

    const ustsTargets = this.sampleUSTS(this.SWARM_COUNT)
    for (let i = 0; i < this.SWARM_COUNT; i++) {
      const tgt = ustsTargets[i]
      const frac = i / this.SWARM_COUNT
      const theta = frac * Math.PI * 10.0 + (i % 2) * Math.PI + (this.rnd() - 0.5) * 0.72
      const radius = 3.2 + Math.pow(this.rnd(), 0.72) * 17.5
      const startY = -14 - frac * 22 - this.rnd() * 8
      const stormY = 2.0 + frac * 28 + (this.rnd() - 0.5) * 5
      const ang1 = theta + 1.05
      const r1 = radius * 0.8 + 3.5

      this.swarm.push({
        colorIdx: (i * 3 + tgt.letterIdx * 2) % SATIN_PALETTE.length,
        theta,
        radius,
        startY,
        stormY,
        stormR: 0.46 + this.rnd() * 0.25,
        ustsR: 0.34,
        phase: this.rnd() * TAU,
        freq: 0.75 + this.rnd() * 0.65,
        stagger: this.rnd() * 0.14,
        cp1x: Math.cos(ang1) * r1,
        cp1y: stormY + 4.2 + (this.rnd() - 0.5) * 4.0,
        cp1z: Math.sin(ang1) * r1 + 3.0,
        cp2x: lerp(Math.cos(ang1) * r1, tgt.x, 0.55) + (this.rnd() - 0.5) * 3.4,
        cp2y: tgt.y + 3.8 + (this.rnd() - 0.5) * 3.0,
        cp2z: tgt.z + 4.8 + (this.rnd() - 0.5) * 2.4,
        tx: tgt.x,
        ty: tgt.y,
        tz: tgt.z,
        sx: 0,
        sy: 0,
        sz: 0,
        pr: 0,
        ribbonAlpha: 0,
        tilt: 0,
        visible: false,
      })
    }

    this.swarmOrder = new Int32Array(this.SWARM_COUNT)
    for (let i = 0; i < this.SWARM_COUNT; i++) this.swarmOrder[i] = i

    this.resize()
    this.targetP = this.readScrollP()
    this.p = this.targetP

    this.attachEvents()
    if (this.reducedMotion) {
      this.renderStaticFrame(0)
    } else {
      this.start()
    }
  }

  private rnd(): number {
    this.rngSeed = (this.rngSeed * 16807) % 2147483647
    return (this.rngSeed - 1) / 2147483646
  }

  public setScrollTrack(el: HTMLElement | null) {
    this.scrollTrackEl = el
  }

  public setHoveredContest(idx: number) {
    this.hoveredContest = idx
  }

  public setHoveredPlatform(idx: number) {
    this.hoveredPlat = idx
  }

  public setReducedMotion(reduced: boolean) {
    if (this.reducedMotion === reduced) return
    this.reducedMotion = reduced
    if (reduced) {
      this.setAutoRoam(false)
      this.stop()
      this.renderStaticFrame(0)
    } else {
      this.start()
    }
  }

  public setAutoRoam(on: boolean) {
    if (this.reducedMotion && on) return
    if (this.autoRoam === on) return
    this.autoRoam = on
    if (on) {
      const maxS = this.getMaxScroll()
      if (window.scrollY >= maxS - 10) {
        window.scrollTo({ top: 0, behavior: 'auto' })
      }
      this.lastAutoY = window.scrollY
    }
    this.callbacks.onRoamChange?.(on)
  }

  public isAutoRoaming(): boolean {
    return this.autoRoam
  }

  public jumpToAct(actIdx: number) {
    this.setAutoRoam(false)
    const idx = clamp(actIdx, 0, ACT_RANGES.length - 1)
    if (this.reducedMotion) return
    const targetFrac = ACT_RANGES[idx][2]
    const maxS = this.getMaxScroll()
    this.targetP = targetFrac
    window.scrollTo(0, Math.round(targetFrac * maxS))
  }

  public launchACBalloon(acIndex: number) {
    if (this.reducedMotion) return
    const dist = 10 + Math.random() * 4.5
    const lat = (Math.random() - 0.5) * 6.4
    const sx = this.cam.pos[0] + this.cam.fx * dist + this.cam.rx * lat - this.cam.ux * 5.8
    const sy = this.cam.pos[1] + this.cam.fy * dist + this.cam.ry * lat - this.cam.uy * 5.8
    const sz = this.cam.pos[2] + this.cam.fz * dist + this.cam.rz * lat - this.cam.uz * 5.8

    this.celebBalloons.push({
      x: sx,
      y: sy,
      z: sz,
      vx: (Math.random() - 0.5) * 0.9,
      vy: 4.1 + Math.random() * 1.8,
      vz: (Math.random() - 0.5) * 0.6,
      colorIdx: Math.max(0, acIndex - 1) % SATIN_PALETTE.length,
      age: 0,
      life: 6.0,
      radius: 0.62 + Math.random() * 0.2,
      phase: Math.random() * TAU,
    })

    const bx = sx + this.cam.ux * 2.5
    const by = sy + this.cam.uy * 2.5
    const bz = sz + this.cam.uz * 2.5
    for (let i = 0; i < 34; i++) {
      const th = Math.random() * TAU
      const ph = Math.acos(2 * Math.random() - 1)
      const spd = 2.4 + Math.random() * 4.6
      this.confetti.push({
        x: bx,
        y: by,
        z: bz,
        vx: Math.sin(ph) * Math.cos(th) * spd,
        vy: Math.cos(ph) * spd + 2.4,
        vz: Math.sin(ph) * Math.sin(th) * spd,
        color: SATIN_PALETTE[Math.floor(Math.random() * SATIN_PALETTE.length)],
        size: 2.2 + Math.random() * 2.6,
        rot: Math.random() * TAU,
        vrot: (Math.random() - 0.5) * 9,
        age: 0,
        life: 1.9 + Math.random() * 0.5,
      })
    }
  }

  public dispose() {
    this.disposed = true
    this.stop()
    this.detachEvents()
  }

  private getMaxScroll(): number {
    if (this.scrollTrackEl) {
      const rect = this.scrollTrackEl.getBoundingClientRect()
      const trackHeight = rect.height || this.scrollTrackEl.offsetHeight
      if (trackHeight > this.viewH) {
        return Math.max(1, trackHeight - this.viewH)
      }
    }
    return Math.max(1, document.documentElement.scrollHeight - this.viewH)
  }

  private readScrollP(): number {
    if (this.reducedMotion) return 0
    return clamp(window.scrollY / this.getMaxScroll(), 0, 1)
  }

  private readonly handleResize = () => {
    this.resize()
    if (this.reducedMotion) {
      this.renderStaticFrame(0)
    }
  }

  private readonly handleScroll = () => {
    if (this.reducedMotion) return
    if (this.autoRoam && Math.abs(window.scrollY - this.lastAutoY) > 24) {
      this.setAutoRoam(false)
    }
    this.targetP = this.readScrollP()
  }

  private readonly handleUserInterrupt = () => {
    if (this.autoRoam) this.setAutoRoam(false)
  }

  private readonly handleMouseMove = (e: MouseEvent) => {
    this.ptrX = e.clientX
    this.ptrY = e.clientY
    this.mouseX = (e.clientX / Math.max(1, this.viewW)) * 2 - 1
    this.mouseY = (e.clientY / Math.max(1, this.viewH)) * 2 - 1
  }

  private readonly handlePointerDown = (e: PointerEvent) => {
    if (this.reducedMotion) return
    const target = e.target as HTMLElement | null
    if (
      target?.closest(
        '.home-card, .site-header, .home-stage-controls, .home-act-rail, button, a, input, select',
      )
    ) {
      return
    }
    if (this.p < 0.3 && this.heroSR > 12) {
      const dx = (e.clientX - this.heroSX) / (this.heroSR * 1.15)
      const dy = (e.clientY - this.heroSY) / (this.heroSR * 1.25)
      if (dx * dx + dy * dy <= 1.0) {
        this.squishV += 10.5
        for (let i = 0; i < 16; i++) {
          const ang = (i / 16) * TAU + Math.random() * 0.4
          const spd = 48 + Math.random() * 68
          this.heroSparks.push({
            x: this.heroSX,
            y: this.heroSY,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 22,
            age: 0,
            life: 0.58 + Math.random() * 0.25,
          })
        }
      }
    }
  }

  private readonly handleVisibilityChange = () => {
    if (this.reducedMotion) return
    if (document.hidden) {
      this.stop()
    } else if (!this.disposed) {
      this.start()
    }
  }

  private attachEvents() {
    window.addEventListener('resize', this.handleResize, { passive: true })
    window.addEventListener('scroll', this.handleScroll, { passive: true })
    window.addEventListener('wheel', this.handleUserInterrupt, { passive: true })
    window.addEventListener('touchstart', this.handleUserInterrupt, { passive: true })
    window.addEventListener('mousemove', this.handleMouseMove, { passive: true })
    window.addEventListener('pointerdown', this.handlePointerDown)
    document.addEventListener('visibilitychange', this.handleVisibilityChange)
  }

  private detachEvents() {
    window.removeEventListener('resize', this.handleResize)
    window.removeEventListener('scroll', this.handleScroll)
    window.removeEventListener('wheel', this.handleUserInterrupt)
    window.removeEventListener('touchstart', this.handleUserInterrupt)
    window.removeEventListener('mousemove', this.handleMouseMove)
    window.removeEventListener('pointerdown', this.handlePointerDown)
    document.removeEventListener('visibilitychange', this.handleVisibilityChange)
  }

  private resize() {
    this.viewW = Math.max(1, window.innerWidth)
    this.viewH = Math.max(1, window.innerHeight)
    this.dpr = Math.min(window.devicePixelRatio || 1, 2)
    this.canvas.width = Math.max(1, Math.floor(this.viewW * this.dpr))
    this.canvas.height = Math.max(1, Math.floor(this.viewH * this.dpr))
    this.canvas.style.width = `${this.viewW}px`
    this.canvas.style.height = `${this.viewH}px`
  }

  private start() {
    if (this.running || this.disposed) return
    this.running = true
    this.lastNow = performance.now()
    this.rafId = requestAnimationFrame(this.frame)
  }

  private stop() {
    this.running = false
    cancelAnimationFrame(this.rafId)
  }

  private renderStaticFrame(progress: number) {
    this.p = progress
    const rig = this.sampleCameraSpline(progress)
    this.cam.pos[0] = rig.ex
    this.cam.pos[1] = rig.ey
    this.cam.pos[2] = rig.ez
    this.cam.target[0] = rig.tx
    this.cam.target[1] = rig.ty
    this.cam.target[2] = rig.tz
    this.cam.fovDeg = rig.fov
    this.cam.rollDeg = 0
    this.updateCameraBasis()

    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    this.drawBackground(progress, 0)
    this.drawHeroBalloon(progress, 0.016, 0)
  }

  private readonly frame = (now: number) => {
    if (!this.running || this.disposed) return
    this.rafId = requestAnimationFrame(this.frame)

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastNow) / 1000))
    this.lastNow = now
    this.elapsed += dt

    if (this.autoRoam) {
      const maxS = this.getMaxScroll()
      const nextY = Math.min(maxS, window.scrollY + dt * (maxS / 42.0))
      this.lastAutoY = nextY
      window.scrollTo(0, nextY)
      this.targetP = this.readScrollP()
      if (nextY >= maxS - 2) {
        this.setAutoRoam(false)
      }
    }

    this.p += (this.targetP - this.p) * (1 - Math.exp(-dt * 4.8))
    if (Math.abs(this.targetP - this.p) < 1e-5) this.p = this.targetP

    const mDamp = 1 - Math.exp(-dt * 5.0)
    this.smx += (this.mouseX - this.smx) * mDamp
    this.smy += (this.mouseY - this.smy) * mDamp

    const rig = this.sampleCameraSpline(this.p)
    const par = this.p < 0.25 ? 0.28 : this.p > 0.72 ? 1.15 : 0.72
    this.cam.pos[0] = rig.ex + this.smx * par + Math.sin(this.elapsed * 0.45) * 0.08
    this.cam.pos[1] = rig.ey - this.smy * (par * 0.45) + Math.cos(this.elapsed * 0.52) * 0.06
    this.cam.pos[2] = rig.ez
    this.cam.target[0] = rig.tx
    this.cam.target[1] = rig.ty
    this.cam.target[2] = rig.tz
    this.cam.fovDeg = rig.fov
    this.cam.rollDeg = rig.roll + this.smx * -0.8
    this.updateCameraBasis()

    const monMode = this.updateMonitor(this.p, this.elapsed)

    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    this.drawBackground(this.p, this.elapsed)
    this.drawAct01Station(this.p, this.elapsed, monMode)
    this.drawAct02Orbits(this.p, this.elapsed)
    this.drawAct03Globe(this.p, this.elapsed)
    this.drawAct04Spiral(this.p, this.elapsed)
    this.drawHeroBalloon(this.p, dt, this.elapsed)
    this.drawAct0506Swarm(this.p, this.elapsed)
    this.drawCelebrations(dt, this.elapsed)

    let nextAct = 6
    for (let i = 0; i < ACT_RANGES.length; i++) {
      if (this.p >= ACT_RANGES[i][0] && this.p < ACT_RANGES[i][1]) {
        nextAct = i
        break
      }
    }
    if (nextAct !== this.activeAct) {
      this.activeAct = nextAct
      this.callbacks.onActChange?.(nextAct)
    }

    const depth = Math.hypot(
      this.cam.pos[0] - this.cam.target[0],
      this.cam.pos[1] - this.cam.target[1],
      this.cam.pos[2] - this.cam.target[2],
    )
    this.callbacks.onTelemetry?.({
      p: this.p,
      act: this.activeAct,
      fovDeg: this.cam.fovDeg,
      rollDeg: this.cam.rollDeg,
      depth,
    })
  }

  private updateCameraBasis() {
    let fx = this.cam.target[0] - this.cam.pos[0]
    let fy = this.cam.target[1] - this.cam.pos[1]
    let fz = this.cam.target[2] - this.cam.pos[2]
    const fl = Math.hypot(fx, fy, fz) || 1
    fx /= fl
    fy /= fl
    fz /= fl

    let rx0 = -fz
    const ry0 = 0
    let rz0 = fx
    const rl = Math.hypot(rx0, ry0, rz0) || 1
    rx0 /= rl
    rz0 /= rl

    const ux0 = ry0 * fz - rz0 * fy
    const uy0 = rz0 * fx - rx0 * fz
    const uz0 = rx0 * fy - ry0 * fx

    const rad = this.cam.rollDeg * DEG
    const cr = Math.cos(rad)
    const sr = Math.sin(rad)

    this.cam.fx = fx
    this.cam.fy = fy
    this.cam.fz = fz
    this.cam.rx = rx0 * cr + ux0 * sr
    this.cam.ry = ry0 * cr + uy0 * sr
    this.cam.rz = rz0 * cr + uz0 * sr

    this.cam.ux = -rx0 * sr + ux0 * cr
    this.cam.uy = -ry0 * sr + uy0 * cr
    this.cam.uz = -rz0 * sr + uz0 * cr

    this.cam.cx = this.viewW * 0.5
    this.cam.cy = this.viewH * 0.5
    this.cam.focal = (this.viewH * 0.5) / Math.tan(this.cam.fovDeg * DEG * 0.5)
  }

  private project3D(x: number, y: number, z: number, out: ProjectedPoint): ProjectedPoint {
    const dx = x - this.cam.pos[0]
    const dy = y - this.cam.pos[1]
    const dz = z - this.cam.pos[2]
    const cz = dx * this.cam.fx + dy * this.cam.fy + dz * this.cam.fz
    if (cz <= this.cam.near) {
      out.ok = false
      out.z = cz
      return out
    }
    const cx = dx * this.cam.rx + dy * this.cam.ry + dz * this.cam.rz
    const cy = dx * this.cam.ux + dy * this.cam.uy + dz * this.cam.uz
    const s = this.cam.focal / cz
    out.x = this.cam.cx + cx * s
    out.y = this.cam.cy - cy * s
    out.z = cz
    out.s = s
    out.ok = true
    return out
  }

  private sampleCameraSpline(p: number) {
    const n = CAM_KEYS.length
    let idx = 0
    for (let i = 0; i < n - 1; i++) {
      if (p >= CAM_KEYS[i].p && p <= CAM_KEYS[i + 1].p) {
        idx = i
        break
      }
      if (p > CAM_KEYS[n - 1].p) idx = n - 2
    }
    const k0 = CAM_KEYS[Math.max(0, idx - 1)]
    const k1 = CAM_KEYS[idx]
    const k2 = CAM_KEYS[Math.min(n - 1, idx + 1)]
    const k3 = CAM_KEYS[Math.min(n - 1, idx + 2)]
    const span = Math.max(1e-5, k2.p - k1.p)
    const u = clamp((p - k1.p) / span, 0, 1)

    const aspect = Math.max(0.45, this.viewW / Math.max(1, this.viewH))
    const isMobile = this.viewW <= 900
    const ustsFitZ = clamp(22.8 / (Math.tan(22.5 * DEG) * aspect), 33.5, 82.0)
    const mobileZBoost = isMobile ? 1.2 : 1.0

    let ex = catmull1D(k0.ex, k1.ex, k2.ex, k3.ex, u)
    let ey = catmull1D(k0.ey, k1.ey, k2.ey, k3.ey, u)
    let ez = catmull1D(k0.ez, k1.ez, k2.ez, k3.ez, u) * mobileZBoost
    let tx = catmull1D(k0.tx, k1.tx, k2.tx, k3.tx, u)
    let ty = catmull1D(k0.ty, k1.ty, k2.ty, k3.ty, u)
    const tz = catmull1D(k0.tz, k1.tz, k2.tz, k3.tz, u)
    const fov = catmull1D(k0.fov, k1.fov, k2.fov, k3.fov, u)
    const roll = catmull1D(k0.roll, k1.roll, k2.roll, k3.roll, u)

    if (p > 0.87) {
      const t6 = smootherstep(0.87, 1.0, p)
      ez = lerp(ez, ustsFitZ, t6)
      if (isMobile) {
        tx = 0
        ex = 0
        ey = lerp(ey, 2.0, t6)
        ty = lerp(ty, -8.5, t6)
      }
    }

    return { ex, ey, ez, tx, ty, tz, fov, roll }
  }

  private evalCatmullRom3(pts: Vec3[], t: number, out: Vec3): Vec3 {
    const n = pts.length - 1
    const scaled = clamp(t, 0, 1) * n
    const i = Math.min(n - 1, Math.floor(scaled))
    const u = scaled - i
    const p0 = pts[Math.max(0, i - 1)]
    const p1 = pts[i]
    const p2 = pts[Math.min(n, i + 1)]
    const p3 = pts[Math.min(n, i + 2)]
    for (let k = 0; k < 3; k++) {
      out[k] = catmull1D(p0[k], p1[k], p2[k], p3[k], u)
    }
    return out
  }

  private sampleUSTS(targetCount: number) {
    const W = 480
    const H = 140
    const oc = document.createElement('canvas')
    oc.width = W
    oc.height = H
    const g = oc.getContext('2d')
    if (!g) {
      return Array.from({ length: targetCount }, (_, i) => ({
        x: ((i % 20) - 10) * 1.4,
        y: 7.6 + (Math.floor(i / 20) - 8) * 0.4,
        z: 0,
        letterIdx: i % 4,
      }))
    }
    g.strokeStyle = '#fff'
    g.lineWidth = 22
    g.lineCap = 'round'
    g.lineJoin = 'round'

    const drawU = (x0: number) => {
      g.beginPath()
      g.moveTo(x0 + 14, 24)
      g.lineTo(x0 + 14, 80)
      g.arc(x0 + 46, 80, 32, Math.PI, 0, true)
      g.lineTo(x0 + 78, 24)
      g.stroke()
    }
    const drawS = (x0: number) => {
      const lx = x0 + 15
      const rx = x0 + 77
      g.beginPath()
      g.moveTo(rx - 3, 37)
      g.bezierCurveTo(rx - 9, 18, lx + 2, 18, lx, 44)
      g.bezierCurveTo(lx, 65, rx, 73, rx, 95)
      g.bezierCurveTo(rx, 119, lx + 7, 121, lx + 3, 102)
      g.stroke()
    }
    const drawT = (x0: number) => {
      g.beginPath()
      g.moveTo(x0 + 4, 24)
      g.lineTo(x0 + 88, 24)
      g.moveTo(x0 + 46, 24)
      g.lineTo(x0 + 46, 114)
      g.stroke()
    }
    drawU(20)
    drawS(136)
    drawT(252)
    drawS(368)

    const img = g.getImageData(0, 0, W, H).data
    const sample = (step: number) => {
      const arr: [number, number][] = []
      for (let y = step * 0.5; y < H; y += step) {
        for (let x = step * 0.5; x < W; x += step) {
          if (img[(Math.floor(y) * W + Math.floor(x)) * 4 + 3] > 125) arr.push([x, y])
        }
      }
      return arr
    }

    let best = sample(7.0)
    let bestDiff = Math.abs(best.length - targetCount)
    for (let step = 5.4; step <= 10.0; step += 0.12) {
      const pts = sample(step)
      const d = Math.abs(pts.length - targetCount)
      if (pts.length >= targetCount && d < bestDiff) {
        bestDiff = d
        best = pts
      }
    }

    const sc = 32.0 / W
    const out: Array<{ x: number; y: number; z: number; letterIdx: number }> = []
    for (let i = 0; i < targetCount; i++) {
      const pair =
        best.length > 0
          ? best[
              best.length >= targetCount
                ? Math.floor((i * best.length) / targetCount)
                : i % best.length
            ]
          : ([W * 0.5, H * 0.5] as [number, number])
      const [px, py] = pair
      const wx = (px - W * 0.5) * sc
      const wy = -(py - H * 0.5) * sc + 7.6
      const wz = -Math.pow(wx / 19.0, 2) * 1.15 + (this.rnd() - 0.5) * 0.22
      const letterIdx = px < 124 ? 0 : px < 240 ? 1 : px < 356 ? 2 : 3
      out.push({ x: wx, y: wy, z: wz, letterIdx })
    }
    return out
  }

  private updateMonitor(p: number, elapsed: number): 'code' | 'judging' | 'ac' {
    let mode: 'code' | 'judging' | 'ac' = 'code'
    let testNum = 0
    let blink = 0
    if (p < 0.14) {
      mode = 'code'
      blink = Math.floor(elapsed * 2.4) % 2
    } else if (p < 0.2) {
      mode = 'judging'
      testNum = Math.min(42, Math.max(1, Math.floor(invLerp(0.14, 0.2, p) * 42) + 1))
    } else {
      mode = 'ac'
    }
    const key = `${mode}_${testNum}_${blink}`
    if (key === this.lastMonKey || !this.monCtx) return mode
    this.lastMonKey = key

    const monCtx = this.monCtx
    const W = 480
    const H = 270
    monCtx.fillStyle = '#0D0F12'
    monCtx.fillRect(0, 0, W, H)
    monCtx.fillStyle = '#14171C'
    monCtx.fillRect(0, 0, W, 24)
    monCtx.fillStyle = '#5E6573'
    for (const x of [14, 25, 36]) {
      monCtx.beginPath()
      monCtx.arc(x, 12, 3, 0, TAU)
      monCtx.fill()
    }
    monCtx.fillStyle = '#949BA8'
    monCtx.font = '11px ui-monospace, Consolas, monospace'
    monCtx.fillText('main.cpp — USTS ACM · SEAT #042', 52, 16)

    const lines: [string, string][] = [
      ['#include <bits/stdc++.h>', '#949BA8'],
      ['using namespace std;', '#949BA8'],
      ['void solve() {', '#ECEEF2'],
      ['  int n, m; cin >> n >> m;', '#ECEEF2'],
      ['  vector<long long> d(n + 1, 1e18);', '#ECEEF2'],
      ['  priority_queue<pair<long long,int>> q;', '#ECEEF2'],
      ['  d[1] = 0; q.push({0, 1});', '#64B99B'],
      ['  while (!q.empty()) relax();', '#949BA8'],
      ['  cout << d[n] << "\\n";', '#ECEEF2'],
    ]
    monCtx.font = '12px ui-monospace, Consolas, monospace'
    for (let i = 0; i < lines.length; i++) {
      const y = 44 + i * 17
      monCtx.fillStyle = '#5E6573'
      monCtx.fillText(String(i + 1).padStart(2, ' '), 12, y)
      monCtx.fillStyle = lines[i][1]
      monCtx.fillText(lines[i][0], 36, y)
    }

    monCtx.fillStyle = '#121417'
    monCtx.fillRect(0, 202, W, 68)
    monCtx.fillStyle = 'rgba(236,238,242,0.12)'
    monCtx.fillRect(0, 202, W, 1)

    if (mode === 'code') {
      monCtx.fillStyle = '#ECEEF2'
      monCtx.font = '600 14px ui-monospace, Consolas, monospace'
      monCtx.fillText(`$ submit main.cpp -p A${blink ? '_' : ' '}`, 16, 228)
      monCtx.fillStyle = '#949BA8'
      monCtx.font = '12px ui-monospace, Consolas, monospace'
      monCtx.fillText('g++ -O2 -std=c++20 · ready', 16, 250)
    } else if (mode === 'judging') {
      monCtx.fillStyle = '#ECEEF2'
      monCtx.font = '600 14px ui-monospace, Consolas, monospace'
      monCtx.fillText(`Judging #${String(testNum).padStart(2, '0')} / 42`, 16, 226)
      monCtx.fillStyle = '#1D2128'
      monCtx.fillRect(16, 238, 448, 12)
      monCtx.fillStyle = '#3E9175'
      monCtx.fillRect(16, 238, 448 * (testNum / 42), 12)
    } else {
      monCtx.fillStyle = 'rgba(62, 145, 117, 0.14)'
      monCtx.fillRect(0, 203, W, 67)
      monCtx.fillStyle = '#121417'
      monCtx.fillRect(36, 62, 408, 110)
      monCtx.strokeStyle = '#64B99B'
      monCtx.lineWidth = 2
      monCtx.strokeRect(36, 62, 408, 110)
      monCtx.fillStyle = '#64B99B'
      monCtx.font = '700 38px ui-monospace, Consolas, monospace'
      monCtx.fillText('ACCEPTED', 142, 116)
      monCtx.fillStyle = '#ECEEF2'
      monCtx.font = '500 15px ui-monospace, Consolas, monospace'
      monCtx.fillText('128ms  ·  4.2MB  ·  VERIFIED', 108, 148)
      monCtx.fillStyle = '#64B99B'
      monCtx.font = '600 13.5px ui-monospace, Consolas, monospace'
      monCtx.fillText('STATUS: ACCEPTED · 128ms  [CLEAT LOCKED]', 16, 240)
    }
    monCtx.strokeStyle = mode === 'ac' ? '#3E9175' : 'rgba(236,238,242,0.2)'
    monCtx.lineWidth = 2
    monCtx.strokeRect(1, 1, W - 2, H - 2)
    return mode
  }

  private drawPerspectiveQuad(
    srcCanvas: HTMLCanvasElement,
    p0: ProjectedPoint,
    p1: ProjectedPoint,
    p2: ProjectedPoint,
    p3: ProjectedPoint,
    alpha: number,
    cols = 4,
    rows = 3,
  ) {
    if (!p0.ok || !p1.ok || !p2.ok || !p3.ok || alpha <= 0.01) return
    const ctx = this.ctx
    const sw = srcCanvas.width
    const sh = srcCanvas.height

    const bilerp = (u: number, v: number): [number, number] => [
      lerp(lerp(p0.x, p1.x, u), lerp(p3.x, p2.x, u), v),
      lerp(lerp(p0.y, p1.y, u), lerp(p3.y, p2.y, u), v),
    ]

    const drawTri = (
      sx0: number,
      sy0: number,
      sx1: number,
      sy1: number,
      sx2: number,
      sy2: number,
      dx0: number,
      dy0: number,
      dx1: number,
      dy1: number,
      dx2: number,
      dy2: number,
    ) => {
      const det = (sx1 - sx0) * (sy2 - sy0) - (sx2 - sx0) * (sy1 - sy0)
      if (Math.abs(det) < 1e-4) return
      const a = ((dx1 - dx0) * (sy2 - sy0) - (dx2 - dx0) * (sy1 - sy0)) / det
      const b = ((dy1 - dy0) * (sy2 - sy0) - (dy2 - dy0) * (sy1 - sy0)) / det
      const c = ((sx1 - sx0) * (dx2 - dx0) - (sx2 - sx0) * (dx1 - dx0)) / det
      const d = ((sx1 - sx0) * (dy2 - dy0) - (sx2 - sx0) * (dy1 - dy0)) / det
      const e = dx0 - a * sx0 - c * sy0
      const f = dy0 - b * sx0 - d * sy0
      const cx = (dx0 + dx1 + dx2) / 3
      const cy = (dy0 + dy1 + dy2) / 3
      const ex = (x: number, cv: number) => x + (x > cv ? 0.6 : -0.6)

      ctx.save()
      ctx.beginPath()
      ctx.moveTo(ex(dx0, cx), ex(dy0, cy))
      ctx.lineTo(ex(dx1, cx), ex(dy1, cy))
      ctx.lineTo(ex(dx2, cx), ex(dy2, cy))
      ctx.closePath()
      ctx.clip()
      ctx.transform(a, b, c, d, e, f)
      ctx.drawImage(srcCanvas, 0, 0)
      ctx.restore()
    }

    ctx.save()
    ctx.globalAlpha = clamp(alpha, 0, 1)
    for (let r = 0; r < rows; r++) {
      const v0 = r / rows
      const v1 = (r + 1) / rows
      for (let c = 0; c < cols; c++) {
        const u0 = c / cols
        const u1 = (c + 1) / cols
        const tl = bilerp(u0, v0)
        const tr = bilerp(u1, v0)
        const br = bilerp(u1, v1)
        const bl = bilerp(u0, v1)
        const sx0 = u0 * sw
        const sx1 = u1 * sw
        const sy0 = v0 * sh
        const sy1 = v1 * sh
        drawTri(sx0, sy0, sx1, sy0, sx1, sy1, tl[0], tl[1], tr[0], tr[1], br[0], br[1])
        drawTri(sx0, sy0, sx1, sy1, sx0, sy1, tl[0], tl[1], br[0], br[1], bl[0], bl[1])
      }
    }
    ctx.restore()
  }

  private updateRibbon(
    kx: number,
    ky: number,
    kz: number,
    scale: number,
    dockFactor: number,
    dt: number,
    elapsed: number,
  ) {
    const totalLen = lerp(2.7 * scale, 1.02, dockFactor)
    const segLen = totalLen / (this.RIBBON_N - 1)
    if (!this.ribInit) {
      for (let i = 0; i < this.RIBBON_N; i++) {
        this.ribCurr[i][0] = kx
        this.ribCurr[i][1] = ky - i * segLen
        this.ribCurr[i][2] = kz
        this.ribPrev[i][0] = kx
        this.ribPrev[i][1] = ky - i * segLen
        this.ribPrev[i][2] = kz
      }
      this.ribInit = true
    }
    this.ribCurr[0][0] = kx
    this.ribCurr[0][1] = ky
    this.ribCurr[0][2] = kz
    this.ribPrev[0][0] = kx
    this.ribPrev[0][1] = ky
    this.ribPrev[0][2] = kz

    const grav = 11.2 * dt * dt * Math.max(0.45, scale)
    const wAmp = (1 - dockFactor * 0.72) * dt * dt
    const wx = Math.sin(elapsed * 1.65) * 0.9 * wAmp
    const wz = Math.cos(elapsed * 1.25) * 0.6 * wAmp

    for (let i = 1; i < this.RIBBON_N; i++) {
      const c = this.ribCurr[i]
      const pr = this.ribPrev[i]
      const vx = (c[0] - pr[0]) * 0.94
      const vy = (c[1] - pr[1]) * 0.94
      const vz = (c[2] - pr[2]) * 0.94
      pr[0] = c[0]
      pr[1] = c[1]
      pr[2] = c[2]
      const f = i / this.RIBBON_N
      c[0] += vx + wx * f
      c[1] += vy - grav
      c[2] += vz + wz * f
    }

    const last = this.RIBBON_N - 1
    if (dockFactor > 0.002) {
      const pull = clamp(dockFactor * 0.72 + (dockFactor > 0.88 ? 0.28 : 0), 0, 1)
      this.ribCurr[last][0] = lerp(this.ribCurr[last][0], this.DESK_CLIP[0], pull)
      this.ribCurr[last][1] = lerp(this.ribCurr[last][1], this.DESK_CLIP[1], pull)
      this.ribCurr[last][2] = lerp(this.ribCurr[last][2], this.DESK_CLIP[2], pull)
      this.ribPrev[last][0] = this.ribCurr[last][0]
      this.ribPrev[last][1] = this.ribCurr[last][1]
      this.ribPrev[last][2] = this.ribCurr[last][2]
    }

    for (let it = 0; it < 6; it++) {
      this.ribCurr[0][0] = kx
      this.ribCurr[0][1] = ky
      this.ribCurr[0][2] = kz
      if (dockFactor > 0.86) {
        this.ribCurr[last][0] = this.DESK_CLIP[0]
        this.ribCurr[last][1] = this.DESK_CLIP[1]
        this.ribCurr[last][2] = this.DESK_CLIP[2]
      }
      for (let i = 1; i < this.RIBBON_N; i++) {
        const a = this.ribCurr[i - 1]
        const b = this.ribCurr[i]
        const dx = b[0] - a[0]
        const dy = b[1] - a[1]
        const dz = b[2] - a[2]
        const dist = Math.hypot(dx, dy, dz) || 1e-6
        const diff = (dist - segLen) / dist
        if (i === 1) {
          b[0] -= dx * diff
          b[1] -= dy * diff
          b[2] -= dz * diff
        } else if (i === last && dockFactor > 0.86) {
          a[0] += dx * diff
          a[1] += dy * diff
          a[2] += dz * diff
        } else {
          a[0] += dx * diff * 0.5
          a[1] += dy * diff * 0.5
          a[2] += dz * diff * 0.5
          b[0] -= dx * diff * 0.5
          b[1] -= dy * diff * 0.5
          b[2] -= dz * diff * 0.5
        }
      }
    }
  }

  private draw3DLine(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    stroke: string,
    lw = 1,
  ) {
    this.project3D(ax, ay, az, this.P0)
    this.project3D(bx, by, bz, this.P1)
    if (!this.P0.ok || !this.P1.ok) return
    this.ctx.beginPath()
    this.ctx.moveTo(this.P0.x, this.P0.y)
    this.ctx.lineTo(this.P1.x, this.P1.y)
    this.ctx.strokeStyle = stroke
    this.ctx.lineWidth = lw
    this.ctx.stroke()
  }

  private draw3DQuad(verts: Vec3[], fill: string | null, stroke: string | null, lw = 1) {
    const pts: ProjectedPoint[] = []
    for (const v of verts) {
      const q: ProjectedPoint = { x: 0, y: 0, z: 0, s: 0, ok: false }
      this.project3D(v[0], v[1], v[2], q)
      if (!q.ok) return
      pts.push(q)
    }
    const ctx = this.ctx
    ctx.beginPath()
    ctx.moveTo(pts[0].x, pts[0].y)
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y)
    ctx.closePath()
    if (fill) {
      ctx.fillStyle = fill
      ctx.fill()
    }
    if (stroke) {
      ctx.strokeStyle = stroke
      ctx.lineWidth = lw
      ctx.stroke()
    }
  }

  private draw3DBox(
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    topC: string,
    frontC: string,
    sideC: string,
    edgeC: string | null,
  ) {
    const x0 = cx - w * 0.5
    const x1 = cx + w * 0.5
    const y0 = cy - h * 0.5
    const y1 = cy + h * 0.5
    const z0 = cz - d * 0.5
    const z1 = cz + d * 0.5
    const faces = [
      {
        c: [cx, y1, cz] as Vec3,
        v: [
          [x0, y1, z0],
          [x1, y1, z0],
          [x1, y1, z1],
          [x0, y1, z1],
        ] as Vec3[],
        col: topC,
        vis: this.cam.pos[1] > y1,
      },
      {
        c: [cx, cy, z1] as Vec3,
        v: [
          [x0, y1, z1],
          [x1, y1, z1],
          [x1, y0, z1],
          [x0, y0, z1],
        ] as Vec3[],
        col: frontC,
        vis: this.cam.pos[2] > z1,
      },
      {
        c: [cx, cy, z0] as Vec3,
        v: [
          [x1, y1, z0],
          [x0, y1, z0],
          [x0, y0, z0],
          [x1, y0, z0],
        ] as Vec3[],
        col: frontC,
        vis: this.cam.pos[2] < z0,
      },
      {
        c: [x1, cy, cz] as Vec3,
        v: [
          [x1, y1, z1],
          [x1, y1, z0],
          [x1, y0, z0],
          [x1, y0, z1],
        ] as Vec3[],
        col: sideC,
        vis: this.cam.pos[0] > x1,
      },
      {
        c: [x0, cy, cz] as Vec3,
        v: [
          [x0, y1, z0],
          [x0, y1, z1],
          [x0, y0, z1],
          [x0, y0, z0],
        ] as Vec3[],
        col: sideC,
        vis: this.cam.pos[0] < x0,
      },
    ]
      .filter((f) => f.vis)
      .map((f) => ({
        ...f,
        dist:
          (f.c[0] - this.cam.pos[0]) ** 2 +
          (f.c[1] - this.cam.pos[1]) ** 2 +
          (f.c[2] - this.cam.pos[2]) ** 2,
      }))
      .sort((a, b) => b.dist - a.dist)

    for (const face of faces) {
      this.draw3DQuad(face.v, face.col, edgeC, 0.75)
    }
  }

  private draw3DTag(x: number, y: number, z: number, text: string, active: boolean, alpha: number) {
    if (alpha <= 0.02) return
    this.project3D(x, y, z, this.P0)
    if (!this.P0.ok) return
    const ctx = this.ctx
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.font = '500 10.5px ui-monospace, Consolas, monospace'
    const tw = ctx.measureText(text).width
    const w = tw + 16
    const h = 20
    const rx = this.P0.x - w * 0.5
    const ry = this.P0.y - h * 0.5
    ctx.fillStyle = active ? 'rgba(62, 145, 117, 0.24)' : 'rgba(18, 20, 23, 0.86)'
    ctx.strokeStyle = active ? 'rgba(100, 185, 155, 0.8)' : 'rgba(255, 255, 255, 0.14)'
    ctx.lineWidth = 1
    ctx.beginPath()
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(rx, ry, w, h, 4)
    } else {
      ctx.rect(rx, ry, w, h)
    }
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = active ? '#64B99B' : '#ECEEF2'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, this.P0.x, this.P0.y + 0.5)
    ctx.restore()
  }

  private drawBackground(p: number, elapsed: number) {
    const ctx = this.ctx
    ctx.fillStyle = '#0B0C0E'
    ctx.fillRect(0, 0, this.viewW, this.viewH)

    for (let g = -36; g <= 36; g += 6) {
      this.draw3DLine(g, 0, -36, g, 0, 36, 'rgba(236,238,242,0.055)', 0.7)
      this.draw3DLine(-36, 0, g, 36, 0, g, 'rgba(236,238,242,0.055)', 0.7)
    }

    const beaconAlpha = (1 - smoothstep(0.08, 0.18, p)) * 0.22
    if (beaconAlpha > 0.01) {
      this.project3D(0, 0.8, 0, this.P0)
      this.project3D(0, 14, 0, this.P1)
      if (this.P0.ok && this.P1.ok) {
        const bg = ctx.createLinearGradient(this.P0.x, this.P0.y, this.P1.x, this.P1.y)
        bg.addColorStop(0, `rgba(100,185,155,${beaconAlpha.toFixed(3)})`)
        bg.addColorStop(1, 'rgba(100,185,155,0)')
        ctx.strokeStyle = bg
        ctx.lineWidth = 18
        ctx.beginPath()
        ctx.moveTo(this.P0.x, this.P0.y)
        ctx.lineTo(this.P1.x, this.P1.y)
        ctx.stroke()
      }
    }

    const rot = elapsed * 0.008 + p * 0.3
    const cr = Math.cos(rot)
    const sr = Math.sin(rot)
    for (let i = 0; i < this.STAR_COUNT; i++) {
      const st = this.stars[i]
      this.project3D(st.x * cr - st.z * sr, st.y, st.x * sr + st.z * cr, this.P0)
      if (
        !this.P0.ok ||
        this.P0.x < -8 ||
        this.P0.x > this.viewW + 8 ||
        this.P0.y < -8 ||
        this.P0.y > this.viewH + 8
      ) {
        continue
      }
      const fade = Math.exp(-this.P0.z * 0.014)
      const tw = 0.55 + 0.45 * Math.sin(elapsed * 1.4 + st.phase)
      const r = clamp(st.size * (this.P0.s * 0.024), 0.5, 1.9)
      ctx.fillStyle = st.bright
        ? `rgba(236,238,242,${(fade * tw * 0.48).toFixed(3)})`
        : `rgba(148,155,168,${(fade * tw * 0.28).toFixed(3)})`
      ctx.beginPath()
      ctx.arc(this.P0.x, this.P0.y, r, 0, TAU)
      ctx.fill()
    }
  }

  private drawAct01Station(p: number, elapsed: number, monMode: 'code' | 'judging' | 'ac') {
    const venueAlpha = 1 - smoothstep(0.27, 0.34, p)
    if (venueAlpha <= 0.01) return
    const ctx = this.ctx

    const sortedN = this.venueNeighbors
      .map((n) => ({ n, d: (n.x - this.cam.pos[0]) ** 2 + (n.z - this.cam.pos[2]) ** 2 }))
      .sort((a, b) => b.d - a.d)

    for (const item of sortedN) {
      const n = item.n
      this.project3D(n.x, 0.78, n.z, this.P0)
      if (!this.P0.ok || this.P0.x < -90 || this.P0.x > this.viewW + 90) continue
      const fog = Math.exp(-this.P0.z * 0.058) * venueAlpha
      if (fog < 0.04) continue
      this.draw3DBox(
        n.x,
        0.4,
        n.z,
        2.0,
        0.76,
        0.92,
        `rgba(24,27,32,${(fog * 0.85).toFixed(3)})`,
        `rgba(18,20,23,${(fog * 0.9).toFixed(3)})`,
        `rgba(15,17,20,${(fog * 0.9).toFixed(3)})`,
        `rgba(236,238,242,${(fog * 0.09).toFixed(3)})`,
      )
      if (n.balloon) {
        const bl = n.balloon
        const bx = n.x + bl.dx + Math.sin(elapsed + bl.phase) * 0.05
        const by = bl.y + Math.sin(elapsed * 1.4 + bl.phase) * 0.04
        const bz = n.z + bl.dz
        this.draw3DLine(
          bx,
          by - 0.25,
          bz,
          n.x + bl.dx,
          0.8,
          n.z + bl.dz,
          `rgba(148,155,168,${(fog * 0.24).toFixed(3)})`,
          0.75,
        )
        this.project3D(bx, by, bz, this.P1)
        if (this.P1.ok && 0.24 * this.P1.s > 1.2) {
          const sc = (0.24 * this.P1.s) / this.SPR_R
          ctx.save()
          ctx.globalAlpha = fog * 0.62
          ctx.drawImage(
            this.balloonSprites[bl.colorIdx],
            this.P1.x - this.SPR_CX * sc,
            this.P1.y - this.SPR_CY * sc,
            this.SPR_W * sc,
            this.SPR_H * sc,
          )
          ctx.restore()
        }
      }
    }

    const a = venueAlpha * smoothstep(0.05, 0.14, p)
    if (a <= 0.015) return

    const topC = `rgba(30,34,40,${(0.96 * a).toFixed(3)})`
    const frontC = `rgba(21,24,29,${(0.97 * a).toFixed(3)})`
    const darkC = `rgba(16,18,22,${(0.98 * a).toFixed(3)})`
    const edgeC = `rgba(236,238,242,${(0.15 * a).toFixed(3)})`
    const trimC =
      monMode === 'ac'
        ? `rgba(100,185,155,${(0.92 * a).toFixed(3)})`
        : `rgba(236,238,242,${(0.32 * a).toFixed(3)})`

    for (const l of [
      [-1.02, 0.38, -0.44],
      [1.02, 0.38, -0.44],
      [-1.02, 0.38, 0.44],
      [1.02, 0.38, 0.44],
    ] as Vec3[]) {
      this.draw3DBox(l[0], l[1], l[2], 0.06, 0.76, 0.06, darkC, darkC, darkC, edgeC)
    }
    this.draw3DBox(0, 0.78, 0, 2.38, 0.065, 1.12, topC, frontC, darkC, edgeC)
    this.draw3DLine(-1.19, 0.78, 0.562, 1.19, 0.78, 0.562, trimC, 1.6)

    this.draw3DBox(
      -0.78,
      0.822,
      0.2,
      0.28,
      0.014,
      0.34,
      `rgba(212,216,224,${(0.85 * a).toFixed(3)})`,
      edgeC,
      edgeC,
      null,
    )
    this.draw3DBox(
      -0.08,
      0.826,
      0.22,
      0.52,
      0.022,
      0.17,
      `rgba(26,30,36,${(0.96 * a).toFixed(3)})`,
      darkC,
      darkC,
      edgeC,
    )
    this.draw3DBox(
      0.36,
      0.825,
      0.23,
      0.075,
      0.024,
      0.12,
      `rgba(26,30,36,${(0.96 * a).toFixed(3)})`,
      darkC,
      darkC,
      edgeC,
    )

    this.draw3DBox(-0.8, 0.9, -0.34, 0.58, 0.18, 0.03, darkC, darkC, darkC, edgeC)
    this.project3D(-1.08, 0.985, -0.323, this.P0)
    this.project3D(-0.52, 0.985, -0.323, this.P1)
    this.project3D(-0.52, 0.815, -0.323, this.P2)
    this.project3D(-1.08, 0.815, -0.323, this.P3)
    this.drawPerspectiveQuad(this.placardCanvas, this.P0, this.P1, this.P2, this.P3, a, 2, 1)

    this.draw3DBox(-0.06, 0.825, -0.22, 0.34, 0.018, 0.22, darkC, darkC, darkC, edgeC)
    this.draw3DBox(-0.06, 0.98, -0.25, 0.055, 0.3, 0.035, darkC, darkC, darkC, edgeC)
    this.draw3DBox(-0.06, 1.32, -0.21, 1.06, 0.62, 0.04, darkC, darkC, darkC, trimC)
    this.project3D(-0.56, 1.6, -0.188, this.P0)
    this.project3D(0.44, 1.6, -0.188, this.P1)
    this.project3D(0.44, 1.04, -0.188, this.P2)
    this.project3D(-0.56, 1.04, -0.188, this.P3)
    this.drawPerspectiveQuad(this.monCanvas, this.P0, this.P1, this.P2, this.P3, a, 4, 3)

    this.draw3DBox(
      this.DESK_CLIP[0],
      0.828,
      this.DESK_CLIP[2],
      0.11,
      0.024,
      0.11,
      topC,
      darkC,
      darkC,
      trimC,
    )
    this.draw3DLine(
      this.DESK_CLIP[0],
      0.835,
      this.DESK_CLIP[2],
      this.DESK_CLIP[0],
      this.DESK_CLIP[1],
      this.DESK_CLIP[2],
      trimC,
      2.0,
    )

    if (p > 0.17 && p < 0.3) {
      const cyc = (elapsed * 0.58) % 1
      const rad = 0.1 + cyc * 1.0
      ctx.beginPath()
      for (let s = 0; s <= 32; s++) {
        const ang = (s / 32) * TAU
        this.project3D(
          this.DESK_CLIP[0] + Math.cos(ang) * rad,
          0.818,
          this.DESK_CLIP[2] + Math.sin(ang) * rad,
          this.P1,
        )
        if (!this.P1.ok) continue
        if (s === 0) ctx.moveTo(this.P1.x, this.P1.y)
        else ctx.lineTo(this.P1.x, this.P1.y)
      }
      ctx.closePath()
      ctx.strokeStyle = `rgba(100,185,155,${((1 - cyc) * 0.58 * a).toFixed(3)})`
      ctx.lineWidth = 1.4
      ctx.stroke()
    }

    const pipeA = smoothstep(0.16, 0.21, p) * (1 - smoothstep(0.26, 0.31, p))
    if (pipeA > 0.01) {
      const nodes = [
        { x: -1.32, y: 2.04, z: -0.2, label: '复杂条件' },
        { x: -0.5, y: 2.22, z: -0.22, label: '抽象模型' },
        { x: 0.28, y: 2.36, z: -0.24, label: '代码实现' },
        { x: 0.95, y: 3.08, z: -0.24, label: 'ACCEPTED' },
      ]
      const pulse = (elapsed * 0.68) % 3
      for (let i = 0; i < 3; i++) {
        const n0 = nodes[i]
        const n1 = nodes[i + 1]
        this.draw3DLine(
          n0.x,
          n0.y,
          n0.z,
          n1.x,
          n1.y,
          n1.z,
          `rgba(100,185,155,${(0.45 * pipeA).toFixed(3)})`,
          1.3,
        )
        if (pulse >= i && pulse <= i + 1) {
          const t = pulse - i
          this.project3D(lerp(n0.x, n1.x, t), lerp(n0.y, n1.y, t), lerp(n0.z, n1.z, t), this.P1)
          if (this.P1.ok) {
            ctx.fillStyle = `rgba(100,185,155,${(0.95 * pipeA).toFixed(3)})`
            ctx.beginPath()
            ctx.arc(this.P1.x, this.P1.y, 3.0, 0, TAU)
            ctx.fill()
          }
        }
      }
      nodes.forEach((nd, idx) =>
        this.draw3DTag(
          nd.x,
          nd.y,
          nd.z,
          nd.label,
          idx === 3 ? monMode === 'ac' : Math.floor(pulse) === idx,
          pipeA,
        ),
      )
    }
  }

  private drawHeroBalloon(p: number, dt: number, elapsed: number) {
    const fade = 1 - smoothstep(0.26, 0.32, p)
    if (fade <= 0.01) {
      this.heroSR = 0
      this.canvas.style.cursor = 'default'
      return
    }
    const ctx = this.ctx
    const descentT = smootherstep(0.02, 0.18, p)
    const dockFactor = smoothstep(0.15, 0.2, p)
    this.evalCatmullRom3(this.heroCurvePts, descentT, this.heroPos)

    const wScale = lerp(1.16, 0.54, smootherstep(0.03, 0.18, p))
    const bx = this.heroPos[0] + Math.sin(elapsed * 1.1) * (0.07 + 0.06 * (1 - dockFactor))
    const by =
      this.heroPos[1] + Math.sin(elapsed * 1.7) * lerp(0.14, 0.06, dockFactor) + this.squish * 0.1
    const bz = this.heroPos[2] + Math.cos(elapsed * 0.9) * 0.05

    this.updateRibbon(bx, by - 1.19 * wScale, bz, wScale, dockFactor, dt, elapsed)

    ctx.beginPath()
    let started = false
    for (let i = 0; i < this.RIBBON_N; i++) {
      this.project3D(this.ribCurr[i][0], this.ribCurr[i][1], this.ribCurr[i][2], this.P0)
      if (!this.P0.ok) continue
      if (!started) {
        ctx.moveTo(this.P0.x, this.P0.y)
        started = true
      } else {
        ctx.lineTo(this.P0.x, this.P0.y)
      }
    }
    ctx.strokeStyle = `rgba(236,238,242,${(0.58 * fade).toFixed(3)})`
    ctx.lineWidth = Math.max(1.0, 1.35 * fade)
    ctx.stroke()

    this.project3D(bx, by, bz, this.P0)
    if (!this.P0.ok) return
    const scrR = wScale * this.P0.s * fade
    this.heroSX = this.P0.x
    this.heroSY = this.P0.y
    this.heroSR = scrR

    let hov = false
    if (!this.reducedMotion && p < 0.29 && scrR > 10) {
      const dx = (this.ptrX - this.heroSX) / (scrR * 1.1)
      const dy = (this.ptrY - this.heroSY) / (scrR * 1.2)
      hov = dx * dx + dy * dy <= 1.0
    }
    this.canvas.style.cursor = hov ? 'pointer' : 'default'

    this.squishV += ((hov ? 0.22 : 0.0) - this.squish) * 70 * dt
    this.squishV *= Math.exp(-5.6 * dt)
    this.squish += this.squishV * dt

    ctx.save()
    ctx.globalAlpha = fade
    ctx.translate(this.P0.x, this.P0.y)
    ctx.rotate(Math.sin(elapsed + 0.5) * 0.06 + this.squish * 0.12)
    renderSatinBalloon(ctx, scrR, HERO_COLOR, 1 + this.squish * 0.2, 1 - this.squish * 0.16)
    ctx.restore()

    for (let i = this.heroSparks.length - 1; i >= 0; i--) {
      const sp = this.heroSparks[i]
      sp.age += dt
      if (sp.age >= sp.life) {
        this.heroSparks.splice(i, 1)
        continue
      }
      sp.x += sp.vx * dt
      sp.y += sp.vy * dt
      sp.vy += 90 * dt
      const a = 1 - sp.age / sp.life
      ctx.fillStyle = `rgba(100,185,155,${a.toFixed(3)})`
      ctx.beginPath()
      ctx.arc(sp.x, sp.y, 2.0 * a + 0.6, 0, TAU)
      ctx.fill()
    }
  }

  private drawAct02Orbits(p: number, elapsed: number) {
    const a = smoothstep(0.26, 0.33, p) * (1 - smoothstep(0.44, 0.5, p))
    if (a <= 0.01) return
    const ctx = this.ctx
    const cx = this.viewW > 900 ? 3.2 : 0
    const cy = 9.2
    const cz = 0
    const tiers = [
      { r: 10.2, yOff: 2.2, label: 'WORLD · ICPC', count: 8, spd: 0.14, contests: [0] },
      {
        r: 7.4,
        yOff: 0.0,
        label: 'CHINA · CCPC / 个人',
        count: 10,
        spd: -0.18,
        contests: [1, 3, 4, 5],
      },
      { r: 4.8, yOff: -2.0, label: 'PROVINCE · JSCPC', count: 6, spd: 0.22, contests: [2] },
    ]
    tiers.forEach((t, ti) => {
      const hot = this.hoveredContest !== -1 && t.contests.includes(this.hoveredContest)
      const pr = hot ? t.r + Math.sin(elapsed * 5) * 0.22 : t.r
      ctx.beginPath()
      let st = false
      for (let s = 0; s <= 64; s++) {
        const ang = (s / 64) * TAU
        this.project3D(cx + Math.cos(ang) * pr, cy + t.yOff, cz + Math.sin(ang) * pr, this.P0)
        if (!this.P0.ok) continue
        if (!st) {
          ctx.moveTo(this.P0.x, this.P0.y)
          st = true
        } else {
          ctx.lineTo(this.P0.x, this.P0.y)
        }
      }
      ctx.closePath()
      ctx.strokeStyle = hot
        ? `rgba(100,185,155,${(0.78 * a).toFixed(3)})`
        : `rgba(236,238,242,${(0.14 * a).toFixed(3)})`
      ctx.lineWidth = hot ? 1.5 : 0.85
      ctx.stroke()
      this.draw3DTag(cx + pr, cy + t.yOff + 0.65, cz, t.label, hot, a * 0.92)

      for (let k = 0; k < t.count; k++) {
        const ang = (k / t.count) * TAU + elapsed * t.spd
        this.project3D(
          cx + Math.cos(ang) * pr,
          cy + t.yOff + Math.sin(elapsed * 1.4 + k + ti) * 0.22,
          cz + Math.sin(ang) * pr,
          this.P0,
        )
        if (!this.P0.ok) continue
        const sc = ((hot ? 0.56 : 0.36) * this.P0.s) / this.SPR_R
        ctx.save()
        ctx.globalAlpha = a * (hot ? 1 : 0.75)
        ctx.drawImage(
          this.balloonSprites[(k + ti * 2) % SATIN_PALETTE.length],
          this.P0.x - this.SPR_CX * sc,
          this.P0.y - this.SPR_CY * sc,
          this.SPR_W * sc,
          this.SPR_H * sc,
        )
        ctx.restore()
      }
    })
  }

  private drawAct03Globe(p: number, elapsed: number) {
    const a = smoothstep(0.43, 0.49, p) * (1 - smoothstep(0.59, 0.65, p))
    if (a <= 0.01) return
    const ctx = this.ctx
    const cx = this.viewW > 900 ? -3.4 : 0
    const cy = 6.2
    const R = 5.0
    const spin = elapsed * 0.16

    ;[-0.6, -0.3, 0, 0.3, 0.6].forEach((lv, li) => {
      const lat = lv * Math.PI * 0.5
      const rr = Math.cos(lat) * R
      const yy = cy + Math.sin(lat) * R
      ctx.beginPath()
      let st = false
      for (let s = 0; s <= 48; s++) {
        const ang = (s / 48) * TAU + spin
        this.project3D(cx + Math.cos(ang) * rr, yy, Math.sin(ang) * rr, this.P0)
        if (!this.P0.ok) continue
        if (!st) {
          ctx.moveTo(this.P0.x, this.P0.y)
          st = true
        } else {
          ctx.lineTo(this.P0.x, this.P0.y)
        }
      }
      ctx.closePath()
      ctx.strokeStyle =
        li === 2
          ? `rgba(62,145,117,${(0.48 * a).toFixed(3)})`
          : `rgba(236,238,242,${(0.11 * a).toFixed(3)})`
      ctx.lineWidth = li === 2 ? 1.2 : 0.8
      ctx.stroke()
    })

    for (let m = 0; m < 8; m++) {
      const lon = (m / 8) * Math.PI + spin
      const cl = Math.cos(lon)
      const sl = Math.sin(lon)
      ctx.beginPath()
      let st = false
      for (let s = 0; s <= 36; s++) {
        const th = (s / 36) * TAU
        const x = Math.cos(th) * R
        const y = Math.sin(th) * R
        this.project3D(cx + x * cl, cy + y, x * sl, this.P0)
        if (!this.P0.ok) continue
        if (!st) {
          ctx.moveTo(this.P0.x, this.P0.y)
          st = true
        } else {
          ctx.lineTo(this.P0.x, this.P0.y)
        }
      }
      ctx.closePath()
      ctx.strokeStyle = `rgba(236,238,242,${(0.1 * a).toFixed(3)})`
      ctx.lineWidth = 0.75
      ctx.stroke()
    }
    this.draw3DTag(cx, cy + R + 1.3, 0, '10+ CONTESTS / WEEK', true, a)

    for (let k = 0; k < 12; k++) {
      const isPlat = k < 5
      const inc = isPlat ? (k - 2) * 0.24 : ((k % 4) - 1.5) * 0.42
      const ang = (k / 12) * TAU + elapsed * (isPlat ? 0.34 : 0.58)
      const rad = isPlat ? 7.0 : 6.0
      const hot = isPlat && this.hoveredPlat === k
      this.project3D(
        cx + Math.cos(ang) * rad,
        cy + Math.sin(ang) * Math.sin(inc) * rad,
        Math.sin(ang) * rad,
        this.P0,
      )
      if (!this.P0.ok) continue
      if (isPlat) {
        const r = (hot ? 0.72 : 0.44) * this.P0.s
        if (hot) {
          ctx.beginPath()
          ctx.arc(this.P0.x, this.P0.y, r * 1.55, 0, TAU)
          ctx.strokeStyle = `rgba(100,185,155,${(0.88 * a).toFixed(3)})`
          ctx.lineWidth = 1.3
          ctx.stroke()
        }
        const sc = r / this.SPR_R
        ctx.save()
        ctx.globalAlpha = a * (hot ? 1 : 0.86)
        ctx.drawImage(
          this.balloonSprites[k % SATIN_PALETTE.length],
          this.P0.x - this.SPR_CX * sc,
          this.P0.y - this.SPR_CY * sc,
          this.SPR_W * sc,
          this.SPR_H * sc,
        )
        ctx.restore()
      } else {
        ctx.fillStyle = `rgba(100,185,155,${(0.75 * a).toFixed(3)})`
        ctx.beginPath()
        ctx.arc(this.P0.x, this.P0.y, 2.2, 0, TAU)
        ctx.fill()
      }
    }
  }

  private drawAct04Spiral(p: number, elapsed: number) {
    const a = smoothstep(0.58, 0.64, p) * (1 - smoothstep(0.72, 0.77, p))
    if (a <= 0.01) return
    const ctx = this.ctx
    const cx = this.viewW > 900 ? 4.4 : 0
    const STEPS = 21
    this.draw3DLine(cx, 0.4, 0, cx, 13.0, 0, `rgba(236,238,242,${(0.2 * a).toFixed(3)})`, 1.2)
    let px = 0
    let py = 0
    let pz = 0
    for (let i = 0; i < STEPS; i++) {
      const frac = i / (STEPS - 1)
      const ang = frac * Math.PI * 3.0 + elapsed * 0.2
      const rad = 4.6 - frac * 1.2
      const wx = cx + Math.cos(ang) * rad
      const wy = 1.2 + frac * 11.0
      const wz = Math.sin(ang) * rad
      if (i > 0) {
        this.draw3DLine(px, py, pz, wx, wy, wz, `rgba(62,145,117,${(0.6 * a).toFixed(3)})`, 1.3)
      }
      this.draw3DLine(cx, wy, 0, wx, wy, wz, `rgba(236,238,242,${(0.14 * a).toFixed(3)})`, 0.8)
      this.project3D(wx, wy, wz, this.P0)
      if (this.P0.ok) {
        ctx.fillStyle =
          i % 3 === 0
            ? `rgba(100,185,155,${(0.92 * a).toFixed(3)})`
            : `rgba(236,238,242,${(0.5 * a).toFixed(3)})`
        ctx.beginPath()
        ctx.arc(this.P0.x, this.P0.y, i % 3 === 0 ? 2.6 : 1.7, 0, TAU)
        ctx.fill()
      }
      px = wx
      py = wy
      pz = wz
    }
    ;[
      { u: 0.14, text: '语法入门' },
      { u: 0.5, text: '基础算法' },
      { u: 0.86, text: '专题突破' },
    ].forEach((sp, idx) => {
      const ang = sp.u * Math.PI * 3.0 + elapsed * 0.2
      const rad = 4.6 - sp.u * 1.2 + 1.3
      this.draw3DTag(
        cx + Math.cos(ang) * rad,
        1.2 + sp.u * 11.0,
        Math.sin(ang) * rad,
        sp.text,
        idx === 2,
        a * 0.94,
      )
    })
    for (let b = 0; b < 3; b++) {
      const u = (b / 3 + elapsed * 0.07) % 1
      const ang = u * Math.PI * 3.0 + elapsed * 0.2
      const rad = 4.6 - u * 1.2
      this.project3D(cx + Math.cos(ang) * rad, 1.6 + u * 11.0, Math.sin(ang) * rad, this.P0)
      if (!this.P0.ok) continue
      const sc = (0.5 * this.P0.s) / this.SPR_R
      ctx.save()
      ctx.globalAlpha = Math.sin(u * Math.PI) * a * 0.94
      ctx.drawImage(
        this.balloonSprites[b % SATIN_PALETTE.length],
        this.P0.x - this.SPR_CX * sc,
        this.P0.y - this.SPR_CY * sc,
        this.SPR_W * sc,
        this.SPR_H * sc,
      )
      ctx.restore()
    }
  }

  private drawAct0506Swarm(p: number, elapsed: number) {
    if (p < 0.7) return
    const ctx = this.ctx
    const stormRise = smootherstep(0.71, 0.83, p)
    const morphBase = invLerp(0.84, 0.96, p)
    const popIn = smoothstep(0.7, 0.75, p)

    const ringA = smoothstep(0.89, 0.96, p)
    if (ringA > 0.01) {
      ;[
        { rx: 16.4, rz: 5.8, c: `rgba(62,145,117,${(0.45 * ringA).toFixed(3)})`, lw: 1.2 },
        { rx: 19.2, rz: 7.0, c: `rgba(197,168,125,${(0.22 * ringA).toFixed(3)})`, lw: 0.85 },
      ].forEach((rg, idx) => {
        ctx.beginPath()
        let st = false
        for (let s = 0; s <= 64; s++) {
          const ang = (s / 64) * TAU + elapsed * (idx === 0 ? 0.09 : -0.06)
          this.project3D(Math.cos(ang) * rg.rx, 1.8, Math.sin(ang) * rg.rz, this.P0)
          if (!this.P0.ok) continue
          if (!st) {
            ctx.moveTo(this.P0.x, this.P0.y)
            st = true
          } else {
            ctx.lineTo(this.P0.x, this.P0.y)
          }
        }
        ctx.closePath()
        ctx.strokeStyle = rg.c
        ctx.lineWidth = rg.lw
        ctx.stroke()
      })
    }

    const sweepX = Math.sin(elapsed * 0.7) * 18.0
    for (let i = 0; i < this.SWARM_COUNT; i++) {
      const b = this.swarm[i]
      const sway = elapsed * b.freq + b.phase
      const ang = b.theta + stormRise * 2.2 + elapsed * 0.16
      const sx0 = Math.cos(ang) * b.radius + Math.sin(sway) * 0.38
      const sy0 = lerp(b.startY, b.stormY, stormRise) + Math.cos(sway * 0.82) * 0.32
      const sz0 = Math.sin(ang) * b.radius + Math.cos(sway * 0.68) * 0.38

      const t = easeInOutCubic(clamp((morphBase - b.stagger * 0.55) / (1 - b.stagger * 0.55), 0, 1))
      const omt = 1 - t
      const w0 = omt * omt * omt
      const w1 = 3 * omt * omt * t
      const w2 = 3 * omt * t * t
      const w3 = t * t * t
      const wx = w0 * sx0 + w1 * b.cp1x + w2 * b.cp2x + w3 * (b.tx + Math.sin(sway * 0.7) * 0.045)
      const wy = w0 * sy0 + w1 * b.cp1y + w2 * b.cp2y + w3 * (b.ty + Math.cos(sway * 0.82) * 0.06)
      const wz = w0 * sz0 + w1 * b.cp1z + w2 * b.cp2z + w3 * (b.tz + Math.sin(sway * 0.58) * 0.045)

      this.project3D(wx, wy, wz, this.P0)
      if (
        !this.P0.ok ||
        this.P0.x < -80 ||
        this.P0.x > this.viewW + 80 ||
        this.P0.y < -90 ||
        this.P0.y > this.viewH + 90
      ) {
        b.visible = false
        b.sz = -1
        continue
      }

      const sweepBoost = t > 0.7 ? Math.exp(-Math.pow((wx - sweepX) / 2.6, 2)) * 0.14 * t : 0
      b.sx = this.P0.x
      b.sy = this.P0.y
      b.sz = this.P0.z
      b.pr = (lerp(b.stormR, b.ustsR, t) + sweepBoost) * popIn * this.P0.s
      b.ribbonAlpha = lerp(0.36, 0.12, smoothstep(0.9, 0.96, p)) * popIn
      b.tilt = Math.sin(sway) * lerp(0.14, 0.035, t)
      b.visible = b.pr > 0.7
    }

    this.swarmOrder.sort((a, b) => this.swarm[b].sz - this.swarm[a].sz)
    for (let k = 0; k < this.SWARM_COUNT; k++) {
      const b = this.swarm[this.swarmOrder[k]]
      if (!b.visible) continue
      const fog = clamp(Math.exp(-Math.max(0, b.sz - 12) * 0.015), 0.24, 1.0)
      const sc = b.pr / this.SPR_R
      if (b.ribbonAlpha > 0.03 && b.pr > 2.2) {
        const kx = b.sx - Math.sin(b.tilt) * b.pr * 1.18
        const ky = b.sy + Math.cos(b.tilt) * b.pr * 1.18
        const wave = Math.sin(elapsed * 2.0 + b.phase) * b.pr * 0.3
        ctx.beginPath()
        ctx.moveTo(kx, ky)
        ctx.quadraticCurveTo(kx + wave, ky + b.pr * 1.05, kx - wave * 0.6, ky + b.pr * 1.95)
        ctx.strokeStyle = `rgba(236,238,242,${(b.ribbonAlpha * fog).toFixed(3)})`
        ctx.lineWidth = clamp(b.pr * 0.055, 0.6, 1.3)
        ctx.stroke()
      }
      ctx.save()
      ctx.globalAlpha = fog
      ctx.translate(b.sx, b.sy)
      if (Math.abs(b.tilt) > 0.015) ctx.rotate(b.tilt)
      ctx.drawImage(
        this.balloonSprites[b.colorIdx],
        -this.SPR_CX * sc,
        -this.SPR_CY * sc,
        this.SPR_W * sc,
        this.SPR_H * sc,
      )
      ctx.restore()
    }
  }

  private drawCelebrations(dt: number, elapsed: number) {
    const ctx = this.ctx
    for (let i = this.celebBalloons.length - 1; i >= 0; i--) {
      const cb = this.celebBalloons[i]
      cb.age += dt
      const lf = cb.age / cb.life
      if (lf >= 1) {
        this.celebBalloons.splice(i, 1)
        continue
      }
      cb.x += (cb.vx + Math.sin(elapsed * 2.1 + cb.phase) * 0.65) * dt
      cb.y += cb.vy * dt
      cb.z += cb.vz * dt
      this.project3D(cb.x, cb.y, cb.z, this.P0)
      if (!this.P0.ok) continue
      const r = cb.radius * Math.min(1, cb.age * 4.5) * this.P0.s
      if (r < 1.5) continue
      const sc = r / this.SPR_R
      ctx.save()
      ctx.globalAlpha = lf > 0.8 ? (1 - lf) / 0.2 : 1
      ctx.translate(this.P0.x, this.P0.y)
      ctx.rotate(Math.sin(elapsed * 2.0 + cb.phase) * 0.12)
      ctx.drawImage(
        this.balloonSprites[cb.colorIdx],
        -this.SPR_CX * sc,
        -this.SPR_CY * sc,
        this.SPR_W * sc,
        this.SPR_H * sc,
      )
      ctx.restore()
    }

    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const cf = this.confetti[i]
      cf.age += dt
      const lf = cf.age / cf.life
      if (lf >= 1) {
        this.confetti.splice(i, 1)
        continue
      }
      const drag = Math.exp(-1.1 * dt)
      cf.vy -= 5.2 * dt
      cf.vx *= drag
      cf.vy *= drag
      cf.vz *= drag
      cf.x += cf.vx * dt
      cf.y += cf.vy * dt
      cf.z += cf.vz * dt
      cf.rot += cf.vrot * dt
      this.project3D(cf.x, cf.y, cf.z, this.P0)
      if (!this.P0.ok) continue
      const sz = clamp(cf.size * (this.P0.s * 0.042), 1.6, 7.2)
      ctx.save()
      ctx.globalAlpha = 1 - Math.pow(lf, 1.45)
      ctx.translate(this.P0.x, this.P0.y)
      ctx.rotate(cf.rot)
      ctx.fillStyle = cf.color
      ctx.fillRect(-sz, -sz * 0.45, sz * 2, sz * 0.9)
      ctx.restore()
    }
  }
}
