import {
  layoutNextLine,
  layoutWithLines,
  prepareWithSegments,
  walkLineRanges,
  type LayoutCursor,
  type PreparedTextWithSegments,
} from '@chenglou/pretext'

const BODY_FONT = '18px "Iowan Old Style", "Palatino Linotype", "Book Antiqua", Palatino, serif'
const BODY_LINE_HEIGHT = 30
const HEADLINE_FONT_FAMILY = '"Iowan Old Style", "Palatino Linotype", "Book Antiqua", Palatino, serif'
const HEADLINE_TEXT = 'LIFESTACK.AI MAKES YOUR CALENDAR FEEL ALIVE'
const GUTTER = 48
const COL_GAP = 40
const BOTTOM_GAP = 20
const DROP_CAP_LINES = 3
const MIN_SLOT_WIDTH = 50
const NARROW_BREAKPOINT = 760
const NARROW_GUTTER = 20
const NARROW_COL_GAP = 20
const NARROW_BOTTOM_GAP = 16
const NARROW_DEMO_SCALE = 0.62
const NARROW_ACTIVE_DEMOS = 2
const NARROW_ORB_SCALE = NARROW_DEMO_SCALE
const NARROW_ACTIVE_ORBS = NARROW_ACTIVE_DEMOS
const DEMO_CARD_OFFSET = 18
const DEMO_CARD_MARGIN = 12
const DEMO_OBSTACLE_HPADDING = 14
const DEMO_OBSTACLE_VPADDING = 6
const DEMO_OBSTACLE_IMAGE = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 146">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#18254A"/>
        <stop offset="55%" stop-color="#251A3D"/>
        <stop offset="100%" stop-color="#1A3550"/>
      </linearGradient>
      <linearGradient id="bar" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#7EF0B7"/>
        <stop offset="100%" stop-color="#86A9FF"/>
      </linearGradient>
    </defs>
    <rect x="0" y="0" width="240" height="146" rx="14" fill="url(#bg)"/>
    <rect x="12" y="12" width="216" height="8" rx="4" fill="url(#bar)"/>
    <text x="14" y="36" fill="#EEF1FF" font-size="10" font-family="Arial, sans-serif" font-weight="700">LIFESTACK.AI DEMO</text>
    <rect x="14" y="46" width="212" height="84" rx="8" fill="rgba(255,255,255,0.08)"/>
    <rect x="24" y="58" width="116" height="6" rx="3" fill="rgba(255,255,255,0.70)"/>
    <rect x="24" y="72" width="186" height="4" rx="2" fill="rgba(255,255,255,0.45)"/>
    <rect x="24" y="84" width="170" height="4" rx="2" fill="rgba(255,255,255,0.34)"/>
    <rect x="24" y="96" width="150" height="4" rx="2" fill="rgba(255,255,255,0.34)"/>
    <rect x="24" y="108" width="94" height="10" rx="5" fill="rgba(130,240,183,0.45)"/>
  </svg>`,
)}`

type Interval = {
  left: number
  right: number
}

type PositionedLine = {
  x: number
  y: number
  width: number
  text: string
}

type TextProjection = {
  headlineLeft: number
  headlineTop: number
  headlineFont: string
  headlineLineHeight: number
  headlineLines: PositionedLine[]
  bodyFont: string
  bodyLineHeight: number
  bodyLines: PositionedLine[]
  pullquoteFont: string
  pullquoteLineHeight: number
  pullquoteLines: PositionedLine[]
}

type RectObstacle = {
  x: number
  y: number
  w: number
  h: number
}

type PullquotePlacement = {
  colIdx: number
  yFrac: number
  wFrac: number
  side: 'left' | 'right'
}

type PullquoteRect = RectObstacle & {
  lines: PositionedLine[]
  colIdx: number
}

type DemoObstacleDefinition = {
  fx: number
  fy: number
  w: number
  h: number
  vx: number
  vy: number
}

type DemoObstacle = {
  x: number
  y: number
  w: number
  h: number
  vx: number
  vy: number
  paused: boolean
}

type Orb = DemoObstacle

type HeadlineFit = {
  fontSize: number
  lines: PositionedLine[]
}

type PullquoteSpec = {
  prepared: PreparedTextWithSegments
  placement: PullquotePlacement
}

type PointerSample = {
  x: number
  y: number
}

type PointerState = {
  x: number
  y: number
}

type DragState = {
  orbIndex: number
  startPointerX: number
  startPointerY: number
  startOrbX: number
  startOrbY: number
}

type InteractionMode = 'idle' | 'text-select'

type AppState = {
  demos: DemoObstacle[]
  pointer: PointerState
  drag: DragState | null
  interactionMode: InteractionMode
  selectionActive: boolean
  events: {
    pointerDown: PointerSample | null
    pointerMove: PointerSample | null
    pointerUp: PointerSample | null
  }
  lastFrameTime: number | null
}

function getRequiredDiv(id: string): HTMLDivElement {
  const element = document.getElementById(id)
  if (!(element instanceof HTMLDivElement)) throw new Error(`#${id} not found`)
  return element
}

function carveTextLineSlots(base: Interval, blocked: Interval[]): Interval[] {
  let slots = [base]
  for (let blockedIndex = 0; blockedIndex < blocked.length; blockedIndex++) {
    const interval = blocked[blockedIndex]!
    const next: Interval[] = []
    for (let slotIndex = 0; slotIndex < slots.length; slotIndex++) {
      const slot = slots[slotIndex]!
      if (interval.right <= slot.left || interval.left >= slot.right) {
        next.push(slot)
        continue
      }
      if (interval.left > slot.left) next.push({ left: slot.left, right: interval.left })
      if (interval.right < slot.right) next.push({ left: interval.right, right: slot.right })
    }
    slots = next
  }
  return slots.filter(slot => slot.right - slot.left >= MIN_SLOT_WIDTH)
}

const BODY_TEXT = `Lifestack.ai is a daily planner designed around human energy, not fixed hourly grids. Instead of forcing every task into a flat timeline, it adapts your day to your peak focus windows, recovery cycles, and real-world constraints.

The core idea is simple: your calendar should understand context. Meetings, deep work, workouts, meals, and sleep are not separate systems. They are one living schedule, and each decision changes the quality of the next hour.

Hover over any line in this layout to reveal a live product demo card. The demo highlights how Lifestack.ai can restructure a day in seconds, keep your priorities visible, and protect the blocks that matter most.

Morning planning starts with energy-aware suggestions. If your strongest cognitive window is from 9:30 to 11:30, high-value tasks get placed there first. Lower-intensity work is moved to lower-energy periods automatically.

When your day changes, Lifestack.ai replans instantly. A delayed meeting, a missed workout, or an unexpected errand does not break your plan. The schedule rebalances so your important work still gets done.

Health data is used as guidance, not noise. Sleep quality, strain, and recovery signals shape recommendations so you can decide with better context. The product does not overwhelm you with charts; it translates signals into action.

For teams, this means better collaboration windows and fewer context switches. For individuals, it means less decision fatigue and more meaningful progress. The system is built to reduce friction, not add another dashboard to babysit.

The result is a planner that behaves like an active copilot. It understands what matters today, helps you protect your focus, and keeps your plan realistic as conditions change.

Lifestack.ai turns your calendar from a static record into a responsive system for performance and wellbeing.`

const PULLQUOTE_TEXTS = [
  '“Lifestack.ai schedules deep work where your energy is highest, then dynamically protects it as your day shifts.”',
  '“Hover the text to preview the live demo card: energy-aware planning, auto-replan, and context-first decisions.”',
]

const stage = getRequiredDiv('stage')
const demoCard = document.createElement('div')
demoCard.className = 'demo-card'
demoCard.innerHTML = `
  <div class="demo-card-kicker">Lifestack.ai Demo</div>
  <div class="demo-card-title">Energy-Aware Daily Planner</div>
  <div class="demo-card-copy">Hover text to inspect a feature.</div>
  <div class="demo-card-metrics">
    <span>Focus fit: <strong>92%</strong></span>
    <span>Replan speed: <strong>&lt; 1s</strong></span>
  </div>
`
stage.appendChild(demoCard)

const demoObstacleDefs: DemoObstacleDefinition[] = [
  { fx: 0.53, fy: 0.24, w: 240, h: 146, vx: 24, vy: 15 },
  { fx: 0.2, fy: 0.56, w: 222, h: 138, vx: -18, vy: 22 },
  { fx: 0.79, fy: 0.6, w: 232, h: 144, vx: 16, vy: -19 },
  { fx: 0.82, fy: 0.17, w: 210, h: 132, vx: -12, vy: 17 },
]

function createDemoObstacleEl(): HTMLDivElement {
  const element = document.createElement('div')
  element.className = 'orb'
  element.style.backgroundImage = `url("${DEMO_OBSTACLE_IMAGE}")`
  element.style.backgroundSize = 'cover'
  element.style.backgroundPosition = 'center'
  stage.appendChild(element)
  return element
}

const W0 = window.innerWidth
const H0 = window.innerHeight

await document.fonts.ready

const preparedBody = prepareWithSegments(BODY_TEXT, BODY_FONT)
const PQ_FONT = `italic 19px ${HEADLINE_FONT_FAMILY}`
const PQ_LINE_HEIGHT = 27
const preparedPullquotes = PULLQUOTE_TEXTS.map(text => prepareWithSegments(text, PQ_FONT))
const pullquoteSpecs: PullquoteSpec[] = [
  { prepared: preparedPullquotes[0]!, placement: { colIdx: 0, yFrac: 0.48, wFrac: 0.52, side: 'right' } },
  { prepared: preparedPullquotes[1]!, placement: { colIdx: 1, yFrac: 0.32, wFrac: 0.5, side: 'left' } },
]
const DROP_CAP_SIZE = BODY_LINE_HEIGHT * DROP_CAP_LINES - 4
const DROP_CAP_FONT = `700 ${DROP_CAP_SIZE}px ${HEADLINE_FONT_FAMILY}`
const DROP_CAP_TEXT = BODY_TEXT[0]!
const preparedDropCap = prepareWithSegments(DROP_CAP_TEXT, DROP_CAP_FONT)

let dropCapWidth = 0
walkLineRanges(preparedDropCap, 9999, line => {
  dropCapWidth = line.width
})
const DROP_CAP_TOTAL_W = Math.ceil(dropCapWidth) + 10

const dropCapEl = document.createElement('div')
dropCapEl.className = 'drop-cap'
dropCapEl.textContent = DROP_CAP_TEXT
dropCapEl.style.font = DROP_CAP_FONT
dropCapEl.style.lineHeight = `${DROP_CAP_SIZE}px`
stage.appendChild(dropCapEl)

const linePool: HTMLSpanElement[] = []
const headlinePool: HTMLSpanElement[] = []
const pullquoteLinePool: HTMLSpanElement[] = []
const pullquoteBoxPool: HTMLDivElement[] = []
const domCache = {
  stage, // cache lifetime: same as page
  dropCap: dropCapEl, // cache lifetime: same as page
  bodyLines: linePool, // cache lifetime: on body line-count changes
  headlineLines: headlinePool, // cache lifetime: on headline line-count changes
  pullquoteLines: pullquoteLinePool, // cache lifetime: on pullquote line-count changes
  pullquoteBoxes: pullquoteBoxPool, // cache lifetime: on pullquote-count changes
  orbs: demoObstacleDefs.map(() => createDemoObstacleEl()), // cache lifetime: same as obstacle defs
}

const st: AppState = {
  demos: demoObstacleDefs.map(definition => ({
    x: definition.fx * W0,
    y: definition.fy * H0,
    w: definition.w,
    h: definition.h,
    vx: definition.vx,
    vy: definition.vy,
    paused: false,
  })),
  pointer: { x: -9999, y: -9999 },
  drag: null,
  interactionMode: 'idle',
  selectionActive: false,
  events: {
    pointerDown: null,
    pointerMove: null,
    pointerUp: null,
  },
  lastFrameTime: null,
}

let committedTextProjection: TextProjection | null = null

function syncPool<T extends HTMLElement>(pool: T[], count: number, create: () => T): void {
  while (pool.length < count) {
    const element = create()
    stage.appendChild(element)
    pool.push(element)
  }
  for (let index = 0; index < pool.length; index++) {
    pool[index]!.style.display = index < count ? '' : 'none'
  }
}

let cachedHeadlineWidth = -1
let cachedHeadlineHeight = -1
let cachedHeadlineMaxSize = -1
let cachedHeadlineFontSize = 24
let cachedHeadlineLines: PositionedLine[] = []

function fitHeadline(maxWidth: number, maxHeight: number, maxSize: number = 92): HeadlineFit {
  if (maxWidth === cachedHeadlineWidth && maxHeight === cachedHeadlineHeight && maxSize === cachedHeadlineMaxSize) {
    return { fontSize: cachedHeadlineFontSize, lines: cachedHeadlineLines }
  }

  cachedHeadlineWidth = maxWidth
  cachedHeadlineHeight = maxHeight
  cachedHeadlineMaxSize = maxSize
  let lo = 20
  let hi = maxSize
  let best = lo
  let bestLines: PositionedLine[] = []

  while (lo <= hi) {
    const size = Math.floor((lo + hi) / 2)
    const font = `700 ${size}px ${HEADLINE_FONT_FAMILY}`
    const lineHeight = Math.round(size * 0.93)
    const prepared = prepareWithSegments(HEADLINE_TEXT, font)
    let breaksWord = false
    let lineCount = 0

    walkLineRanges(prepared, maxWidth, line => {
      lineCount++
      if (line.end.graphemeIndex !== 0) breaksWord = true
    })

    const totalHeight = lineCount * lineHeight
    if (!breaksWord && totalHeight <= maxHeight) {
      best = size
      const result = layoutWithLines(prepared, maxWidth, lineHeight)
      bestLines = result.lines.map((line, index) => ({
        x: 0,
        y: index * lineHeight,
        text: line.text,
        width: line.width,
      }))
      lo = size + 1
    } else {
      hi = size - 1
    }
  }

  cachedHeadlineFontSize = best
  cachedHeadlineLines = bestLines
  return { fontSize: best, lines: bestLines }
}

function layoutColumn(
  prepared: PreparedTextWithSegments,
  startCursor: LayoutCursor,
  regionX: number,
  regionY: number,
  regionW: number,
  regionH: number,
  lineHeight: number,
  rectObstacles: RectObstacle[],
  singleSlotOnly: boolean = false,
): { lines: PositionedLine[], cursor: LayoutCursor } {
  let cursor: LayoutCursor = startCursor
  let lineTop = regionY
  const lines: PositionedLine[] = []
  let textExhausted = false

  while (lineTop + lineHeight <= regionY + regionH && !textExhausted) {
    const bandTop = lineTop
    const bandBottom = lineTop + lineHeight
    const blocked: Interval[] = []

    for (let rectIndex = 0; rectIndex < rectObstacles.length; rectIndex++) {
      const rect = rectObstacles[rectIndex]!
      if (bandBottom <= rect.y || bandTop >= rect.y + rect.h) continue
      blocked.push({ left: rect.x, right: rect.x + rect.w })
    }

    const slots = carveTextLineSlots({ left: regionX, right: regionX + regionW }, blocked)
    if (slots.length === 0) {
      lineTop += lineHeight
      continue
    }

    const orderedSlots = singleSlotOnly
      ? [slots.reduce((best, slot) => {
          const bestWidth = best.right - best.left
          const slotWidth = slot.right - slot.left
          if (slotWidth > bestWidth) return slot
          if (slotWidth < bestWidth) return best
          return slot.left < best.left ? slot : best
        })]
      : [...slots].sort((a, b) => a.left - b.left)

    for (let slotIndex = 0; slotIndex < orderedSlots.length; slotIndex++) {
      const slot = orderedSlots[slotIndex]!
      const slotWidth = slot.right - slot.left
      const line = layoutNextLine(prepared, cursor, slotWidth)
      if (line === null) {
        textExhausted = true
        break
      }
      lines.push({
        x: Math.round(slot.left),
        y: Math.round(lineTop),
        text: line.text,
        width: line.width,
      })
      cursor = line.end
    }

    lineTop += lineHeight
  }

  return { lines, cursor }
}

function hitTestOrbs(orbs: Orb[], px: number, py: number, activeCount: number, radiusScale: number): number {
  for (let index = activeCount - 1; index >= 0; index--) {
    const demo = orbs[index]!
    const halfW = (demo.w * radiusScale) / 2
    const halfH = (demo.h * radiusScale) / 2
    if (px >= demo.x - halfW && px <= demo.x + halfW && py >= demo.y - halfH && py <= demo.y + halfH) {
      return index
    }
  }
  return -1
}

function pointerSampleFromEvent(event: PointerEvent): PointerSample {
  return { x: event.clientX, y: event.clientY }
}

function isSelectableTextTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('.line, .headline-line, .pullquote-line') !== null
}

function hasActiveTextSelection(): boolean {
  const selection = window.getSelection()
  return selection !== null && !selection.isCollapsed && selection.rangeCount > 0
}

function clearQueuedPointerEvents(): void {
  st.events.pointerDown = null
  st.events.pointerMove = null
  st.events.pointerUp = null
}

function updateDemoCard(event: PointerEvent): void {
  if (event.pointerType !== 'mouse') {
    demoCard.classList.remove('is-visible')
    return
  }
  const hoveredLine = event.target instanceof Element
    ? event.target.closest('.line, .headline-line, .pullquote-line')
    : null
  if (hoveredLine === null) {
    demoCard.classList.remove('is-visible')
    return
  }

  const copy = demoCard.querySelector('.demo-card-copy')
  const hoveredText = hoveredLine.textContent?.trim() ?? ''
  if (copy instanceof HTMLDivElement) {
    copy.textContent = hoveredText.length > 120
      ? `${hoveredText.slice(0, 117)}...`
      : hoveredText
  }

  const pageWidth = document.documentElement.clientWidth
  const pageHeight = document.documentElement.clientHeight
  const x = Math.min(
    event.clientX + DEMO_CARD_OFFSET,
    pageWidth - demoCard.offsetWidth - DEMO_CARD_MARGIN,
  )
  const y = Math.min(
    event.clientY + DEMO_CARD_OFFSET,
    pageHeight - demoCard.offsetHeight - DEMO_CARD_MARGIN,
  )
  demoCard.style.left = `${Math.max(DEMO_CARD_MARGIN, x)}px`
  demoCard.style.top = `${Math.max(DEMO_CARD_MARGIN, y)}px`
  demoCard.classList.add('is-visible')
}

function positionedLinesEqual(a: PositionedLine[], b: PositionedLine[]): boolean {
  if (a.length !== b.length) return false
  for (let index = 0; index < a.length; index++) {
    const left = a[index]!
    const right = b[index]!
    if (
      left.x !== right.x ||
      left.y !== right.y ||
      left.width !== right.width ||
      left.text !== right.text
    ) {
      return false
    }
  }
  return true
}

function textProjectionEqual(a: TextProjection | null, b: TextProjection): boolean {
  return a !== null &&
    a.headlineLeft === b.headlineLeft &&
    a.headlineTop === b.headlineTop &&
    a.headlineFont === b.headlineFont &&
    a.headlineLineHeight === b.headlineLineHeight &&
    a.bodyFont === b.bodyFont &&
    a.bodyLineHeight === b.bodyLineHeight &&
    a.pullquoteFont === b.pullquoteFont &&
    a.pullquoteLineHeight === b.pullquoteLineHeight &&
    positionedLinesEqual(a.headlineLines, b.headlineLines) &&
    positionedLinesEqual(a.bodyLines, b.bodyLines) &&
    positionedLinesEqual(a.pullquoteLines, b.pullquoteLines)
}

function projectTextProjection(projection: TextProjection): void {
  syncPool(domCache.headlineLines, projection.headlineLines.length, () => {
    const element = document.createElement('span')
    element.className = 'headline-line'
    return element
  })
  for (let index = 0; index < projection.headlineLines.length; index++) {
    const element = domCache.headlineLines[index]!
    const line = projection.headlineLines[index]!
    element.textContent = line.text
    element.style.left = `${projection.headlineLeft + line.x}px`
    element.style.top = `${projection.headlineTop + line.y}px`
    element.style.font = projection.headlineFont
    element.style.lineHeight = `${projection.headlineLineHeight}px`
  }

  syncPool(domCache.bodyLines, projection.bodyLines.length, () => {
    const element = document.createElement('span')
    element.className = 'line'
    return element
  })
  for (let index = 0; index < projection.bodyLines.length; index++) {
    const element = domCache.bodyLines[index]!
    const line = projection.bodyLines[index]!
    element.textContent = line.text
    element.style.left = `${line.x}px`
    element.style.top = `${line.y}px`
    element.style.font = projection.bodyFont
    element.style.lineHeight = `${projection.bodyLineHeight}px`
  }

  syncPool(domCache.pullquoteLines, projection.pullquoteLines.length, () => {
    const element = document.createElement('span')
    element.className = 'pullquote-line'
    return element
  })
  for (let index = 0; index < projection.pullquoteLines.length; index++) {
    const element = domCache.pullquoteLines[index]!
    const line = projection.pullquoteLines[index]!
    element.textContent = line.text
    element.style.left = `${line.x}px`
    element.style.top = `${line.y}px`
    element.style.font = projection.pullquoteFont
    element.style.lineHeight = `${projection.pullquoteLineHeight}px`
  }
}

function enterTextSelectionMode(): void {
  st.interactionMode = 'text-select'
  clearQueuedPointerEvents()
  st.lastFrameTime = null
  domCache.stage.style.userSelect = ''
  domCache.stage.style.webkitUserSelect = ''
  document.body.style.cursor = ''
}

function syncSelectionState(): void {
  st.selectionActive = hasActiveTextSelection()
  if (st.selectionActive) {
    enterTextSelectionMode()
  } else if (st.interactionMode === 'text-select' && st.drag === null) {
    st.interactionMode = 'idle'
  }
}

function isTextSelectionInteractionActive(): boolean {
  return st.interactionMode === 'text-select' || st.selectionActive
}

let scheduledRaf: number | null = null
function scheduleRender(): void {
  if (scheduledRaf !== null) return
  scheduledRaf = requestAnimationFrame(function renderAndMaybeScheduleEditorialFrame(now) {
    scheduledRaf = null
    if (render(now)) scheduleRender()
  })
}

stage.addEventListener('pointerdown', event => {
  if (isSelectableTextTarget(event.target)) {
    if (event.pointerType === 'touch') enterTextSelectionMode()
    return
  }

  const activeOrbCount = window.innerWidth < NARROW_BREAKPOINT ? NARROW_ACTIVE_ORBS : st.demos.length
  const radiusScale = window.innerWidth < NARROW_BREAKPOINT ? NARROW_ORB_SCALE : 1
  const hitOrbIndex = hitTestOrbs(st.demos, event.clientX, event.clientY, activeOrbCount, radiusScale)
  if (hitOrbIndex !== -1) {
    event.preventDefault()
  } else if (event.pointerType === 'touch' && st.selectionActive) {
    enterTextSelectionMode()
    return
  }
  st.events.pointerDown = pointerSampleFromEvent(event)
  scheduleRender()
})

stage.addEventListener('touchmove', event => {
  if (isTextSelectionInteractionActive()) return
  event.preventDefault()
}, { passive: false })

window.addEventListener('pointermove', event => {
  if (event.pointerType === 'touch' && isTextSelectionInteractionActive() && st.drag === null) return
  updateDemoCard(event)
  st.events.pointerMove = pointerSampleFromEvent(event)
  scheduleRender()
})

window.addEventListener('pointerup', event => {
  if (event.pointerType === 'touch' && isTextSelectionInteractionActive() && st.drag === null) {
    syncSelectionState()
    return
  }
  if (event.pointerType === 'touch') syncSelectionState()
  if (event.pointerType !== 'mouse') demoCard.classList.remove('is-visible')
  st.events.pointerUp = pointerSampleFromEvent(event)
  scheduleRender()
})

window.addEventListener('pointercancel', event => {
  if (event.pointerType === 'touch') syncSelectionState()
  demoCard.classList.remove('is-visible')
  st.events.pointerUp = pointerSampleFromEvent(event)
  scheduleRender()
})
window.addEventListener('blur', () => demoCard.classList.remove('is-visible'))

window.addEventListener('resize', () => scheduleRender())
document.addEventListener('selectionchange', () => {
  syncSelectionState()
  scheduleRender()
})

function render(now: number): boolean {
  if (isTextSelectionInteractionActive() && st.drag === null) {
    return false
  }

  const pageWidth = document.documentElement.clientWidth
  const pageHeight = document.documentElement.clientHeight
  const isNarrow = pageWidth < NARROW_BREAKPOINT
  const gutter = isNarrow ? NARROW_GUTTER : GUTTER
  const colGap = isNarrow ? NARROW_COL_GAP : COL_GAP
  const bottomGap = isNarrow ? NARROW_BOTTOM_GAP : BOTTOM_GAP
  const orbRadiusScale = isNarrow ? NARROW_ORB_SCALE : 1
  const activeOrbCount = isNarrow ? Math.min(NARROW_ACTIVE_ORBS, st.demos.length) : st.demos.length
  const orbs = st.demos

  let pointer = st.pointer
  let drag = st.drag
  if (st.events.pointerDown !== null) {
    const down = st.events.pointerDown
    pointer = down
    if (drag === null) {
      const orbIndex = hitTestOrbs(orbs, down.x, down.y, activeOrbCount, orbRadiusScale)
      if (orbIndex !== -1) {
        const orb = orbs[orbIndex]!
        drag = {
          orbIndex,
          startPointerX: down.x,
          startPointerY: down.y,
          startOrbX: orb.x,
          startOrbY: orb.y,
        }
      }
    }
  }

  if (st.events.pointerMove !== null) {
    const move = st.events.pointerMove
    pointer = move
    if (drag !== null) {
      const orb = orbs[drag.orbIndex]!
      orb.x = drag.startOrbX + (move.x - drag.startPointerX)
      orb.y = drag.startOrbY + (move.y - drag.startPointerY)
    }
  }

  if (st.events.pointerUp !== null) {
    const up = st.events.pointerUp
    pointer = up
    if (drag !== null) {
      const dx = up.x - drag.startPointerX
      const dy = up.y - drag.startPointerY
      const orb = orbs[drag.orbIndex]!
      if (dx * dx + dy * dy < 16) {
        orb.paused = !orb.paused
      } else {
        orb.x = drag.startOrbX + dx
        orb.y = drag.startOrbY + dy
      }
      drag = null
    }
  }

  const draggedOrbIndex = drag?.orbIndex ?? -1
  const lastFrameTime = st.lastFrameTime ?? now
  const dt = Math.min((now - lastFrameTime) / 1000, 0.05)
  let stillAnimating = false

  for (let index = 0; index < orbs.length; index++) {
    if (index >= activeOrbCount) continue
    const orb = orbs[index]!
    const halfW = (orb.w * orbRadiusScale) / 2
    const halfH = (orb.h * orbRadiusScale) / 2
    if (orb.paused || index === draggedOrbIndex) continue
    stillAnimating = true
    orb.x += orb.vx * dt
    orb.y += orb.vy * dt

    if (orb.x - halfW < 0) {
      orb.x = halfW
      orb.vx = Math.abs(orb.vx)
    }
    if (orb.x + halfW > pageWidth) {
      orb.x = pageWidth - halfW
      orb.vx = -Math.abs(orb.vx)
    }
    if (orb.y - halfH < gutter * 0.5) {
      orb.y = halfH + gutter * 0.5
      orb.vy = Math.abs(orb.vy)
    }
    if (orb.y + halfH > pageHeight - bottomGap) {
      orb.y = pageHeight - bottomGap - halfH
      orb.vy = -Math.abs(orb.vy)
    }
  }

  const movingObstacleRects: RectObstacle[] = []
  for (let index = 0; index < activeOrbCount; index++) {
    const orb = orbs[index]!
    const width = orb.w * orbRadiusScale
    const height = orb.h * orbRadiusScale
    movingObstacleRects.push({
      x: orb.x - width / 2 - DEMO_OBSTACLE_HPADDING,
      y: orb.y - height / 2 - DEMO_OBSTACLE_VPADDING,
      w: width + DEMO_OBSTACLE_HPADDING * 2,
      h: height + DEMO_OBSTACLE_VPADDING * 2,
    })
  }

  const headlineWidth = Math.min(pageWidth - gutter * 2 - (isNarrow ? 12 : 0), 1000)
  const maxHeadlineHeight = Math.floor(pageHeight * (isNarrow ? 0.2 : 0.24))
  const { fontSize: headlineSize, lines: headlineLines } = fitHeadline(
    headlineWidth,
    maxHeadlineHeight,
    isNarrow ? 38 : 92,
  )
  const headlineLineHeight = Math.round(headlineSize * 0.93)
  const headlineFont = `700 ${headlineSize}px ${HEADLINE_FONT_FAMILY}`
  const headlineHeight = headlineLines.length * headlineLineHeight

  const bodyTop = gutter + headlineHeight + (isNarrow ? 14 : 20)
  const bodyHeight = pageHeight - bodyTop - bottomGap
  const columnCount = pageWidth > 1000 ? 3 : pageWidth > 640 ? 2 : 1
  const totalGutter = gutter * 2 + colGap * (columnCount - 1)
  const maxContentWidth = Math.min(pageWidth, 1500)
  const columnWidth = Math.floor((maxContentWidth - totalGutter) / columnCount)
  const contentLeft = Math.round((pageWidth - (columnCount * columnWidth + (columnCount - 1) * colGap)) / 2)
  const column0X = contentLeft
  const dropCapRect: RectObstacle = {
    x: column0X - 2,
    y: bodyTop - 2,
    w: DROP_CAP_TOTAL_W,
    h: DROP_CAP_LINES * BODY_LINE_HEIGHT + 2,
  }

  const pullquoteRects: PullquoteRect[] = []
  for (let index = 0; index < pullquoteSpecs.length; index++) {
    if (isNarrow) break
    const { prepared, placement } = pullquoteSpecs[index]!
    if (placement.colIdx >= columnCount) continue

    const pullquoteWidth = Math.round(columnWidth * placement.wFrac)
    const pullquoteLines = layoutWithLines(prepared, pullquoteWidth - 20, PQ_LINE_HEIGHT).lines
    const pullquoteHeight = pullquoteLines.length * PQ_LINE_HEIGHT + 16
    const columnX = contentLeft + placement.colIdx * (columnWidth + colGap)
    const pullquoteX = placement.side === 'right' ? columnX + columnWidth - pullquoteWidth : columnX
    const pullquoteY = Math.round(bodyTop + bodyHeight * placement.yFrac)
    const positionedLines = pullquoteLines.map((line, lineIndex) => ({
      x: pullquoteX + 20,
      y: pullquoteY + 8 + lineIndex * PQ_LINE_HEIGHT,
      text: line.text,
      width: line.width,
    }))

    pullquoteRects.push({
      x: pullquoteX,
      y: pullquoteY,
      w: pullquoteWidth,
      h: pullquoteHeight,
      lines: positionedLines,
      colIdx: placement.colIdx,
    })
  }

  const allBodyLines: PositionedLine[] = []
  let cursor: LayoutCursor = { segmentIndex: 0, graphemeIndex: 1 }
  for (let columnIndex = 0; columnIndex < columnCount; columnIndex++) {
    const columnX = contentLeft + columnIndex * (columnWidth + colGap)
    const rects: RectObstacle[] = [...movingObstacleRects]
    if (columnIndex === 0) rects.push(dropCapRect)
    for (let rectIndex = 0; rectIndex < pullquoteRects.length; rectIndex++) {
      const pullquote = pullquoteRects[rectIndex]!
      if (pullquote.colIdx !== columnIndex) continue
      rects.push({ x: pullquote.x, y: pullquote.y, w: pullquote.w, h: pullquote.h })
    }

    const result = layoutColumn(
      preparedBody,
      cursor,
      columnX,
      bodyTop,
      columnWidth,
      bodyHeight,
      BODY_LINE_HEIGHT,
      rects,
      isNarrow,
    )
    allBodyLines.push(...result.lines)
    cursor = result.cursor
  }

  const pullquoteLines: PositionedLine[] = []
  for (let index = 0; index < pullquoteRects.length; index++) {
    const pullquote = pullquoteRects[index]!
    for (let lineIndex = 0; lineIndex < pullquote.lines.length; lineIndex++) {
      pullquoteLines.push(pullquote.lines[lineIndex]!)
    }
  }

  const hoveredOrbIndex = hitTestOrbs(orbs, pointer.x, pointer.y, activeOrbCount, orbRadiusScale)
  const cursorStyle = drag !== null ? 'grabbing' : hoveredOrbIndex !== -1 ? 'grab' : ''

  st.pointer = pointer
  st.drag = drag
  st.events.pointerDown = null
  st.events.pointerMove = null
  st.events.pointerUp = null
  st.lastFrameTime = stillAnimating ? now : null

  const textProjection: TextProjection = {
    headlineLeft: gutter,
    headlineTop: gutter,
    headlineFont,
    headlineLineHeight,
    headlineLines,
    bodyFont: BODY_FONT,
    bodyLineHeight: BODY_LINE_HEIGHT,
    bodyLines: allBodyLines,
    pullquoteFont: PQ_FONT,
    pullquoteLineHeight: PQ_LINE_HEIGHT,
    pullquoteLines,
  }

  if (!textProjectionEqual(committedTextProjection, textProjection)) {
    projectTextProjection(textProjection)
    committedTextProjection = textProjection
  }

  domCache.dropCap.style.left = `${column0X}px`
  domCache.dropCap.style.top = `${bodyTop}px`

  syncPool(domCache.pullquoteBoxes, pullquoteRects.length, () => {
    const element = document.createElement('div')
    element.className = 'pullquote-box'
    return element
  })
  for (let index = 0; index < pullquoteRects.length; index++) {
    const pullquote = pullquoteRects[index]!
    const boxElement = domCache.pullquoteBoxes[index]!
    boxElement.style.left = `${pullquote.x}px`
    boxElement.style.top = `${pullquote.y}px`
    boxElement.style.width = `${pullquote.w}px`
    boxElement.style.height = `${pullquote.h}px`
  }

  for (let index = 0; index < orbs.length; index++) {
    const orb = orbs[index]!
    const element = domCache.orbs[index]!
    if (index >= activeOrbCount) {
      element.style.display = 'none'
      continue
    }
    const width = orb.w * orbRadiusScale
    const height = orb.h * orbRadiusScale
    element.style.display = ''
    element.style.left = `${orb.x - width / 2}px`
    element.style.top = `${orb.y - height / 2}px`
    element.style.width = `${width}px`
    element.style.height = `${height}px`
    element.style.opacity = orb.paused ? '0.45' : '1'
  }

  domCache.stage.style.userSelect = drag !== null ? 'none' : ''
  domCache.stage.style.webkitUserSelect = drag !== null ? 'none' : ''
  document.body.style.cursor = cursorStyle
  return stillAnimating
}

scheduleRender()
