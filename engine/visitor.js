const $ = id => document.getElementById(id)

export function steady() {
  let pace = 0,
    skip = 2,
    held = null
  return {
    reset() {
      pace = 0
      skip = 2
      held = null
    },
    take(x, y) {
      if (skip > 0) {
        skip--
        return null
      }
      const l = Math.hypot(x, y)
      if (!l) return null
      if (l > 90 && l > pace * 6 + 30) {
        const h = held
        held = [x, y, l]
        if (!h || h[0] * x + h[1] * y < 0.6 * h[2] * l) {
          pace = pace * 0.8 + Math.min(l, 40) * 0.2
          return null
        }
      } else held = null
      pace = pace * 0.7 + Math.min(l, 220) * 0.3
      const k = Math.min(1, 150 / l)
      return [x * k, y * k]
    }
  }
}

export function visitor(A) {
  const { cam, canvas } = A,
    body = document.body,
    touch = matchMedia('(pointer:coarse)').matches || A.small
  const stick = { id: null, x: 0, y: 0, dx: 0, dy: 0 },
    look = { id: null, x: 0, y: 0, sx: 0, sy: 0, t: 0 }
  let started = false,
    yaw = 0,
    pitch = 0,
    t0 = performance.now()
  const turn = (dx, dy, k) => {
    yaw -= dx * k
    pitch = Math.max(-1.35, Math.min(1.35, pitch - dy * k))
  }
  const mouse = steady(),
    plain = () => {
      try {
        canvas.requestPointerLock?.()?.catch?.(() => {})
      } catch {}
    }
  const lock = () => {
    if (touch) return
    try {
      const p = canvas.requestPointerLock?.({ unadjustedMovement: true })
      p?.catch?.(e => {
        if (e.name === 'NotSupportedError') plain()
      })
    } catch {
      plain()
    }
  }
  const locked = () => document.pointerLockElement === canvas,
    hold = e => {
      if (!locked())
        try {
          canvas.setPointerCapture(e.pointerId)
        } catch {}
    }
  let refused = !canvas.requestPointerLock
  document.addEventListener('pointerlockerror', () => (refused = true))
  document.addEventListener('pointerlockchange', () => locked() && (refused = false))
  function start() {
    if (started) return
    started = true
    body.classList.add('started')
    $('welcome').inert = true
    A.sound?.set(true)
    quiet(true)
    lock()
    canvas.focus()
    A.note(
      touch
        ? 'Left thumb walks. Right thumb looks around. Tap to throw.'
        : 'Click to throw, hold to throw farther. 1 2 3 to choose. F for the tunnel fireball. W A S D to walk.'
    )
  }
  $('enter').onclick = start
  A.aim = () => {
    yaw = cam.rotation.y
    pitch = cam.rotation.x
  }
  A.begin = start
  canvas.tabIndex = 0
  canvas.onpointerdown = e => {
    if (!started) return
    e.preventDefault()
    canvas.focus()
    if (e.pointerType === 'touch') {
      hold(e)
      if (stick.id === null && e.clientX < innerWidth * 0.45) {
        Object.assign(stick, { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 })
        const s = $('stick')
        s.style.left = e.clientX + 'px'
        s.style.top = e.clientY + 'px'
        s.classList.add('live')
        s.firstElementChild.style.transform = ''
      } else if (look.id === null)
        Object.assign(look, {
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          sx: e.clientX,
          sy: e.clientY,
          t: performance.now()
        })
      return
    }
    const had = locked()
    if (!had) lock()
    Object.assign(look, {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      sx: e.clientX,
      sy: e.clientY,
      t: performance.now()
    })
    look.aimed = had && e.button === 0
    hold(e)
  }
  canvas.onpointermove = e => {
    if (locked()) {
      const m = mouse.take(e.movementX, e.movementY)
      if (m) turn(m[0], m[1], 0.0019)
      return
    }
    if (e.pointerId === stick.id) {
      let x = (e.clientX - stick.x) / 52,
        y = (e.clientY - stick.y) / 52
      const l = Math.hypot(x, y)
      if (l > 1) {
        x /= l
        y /= l
      }
      stick.dx = x
      stick.dy = y
      $('stick').firstElementChild.style.transform = `translate(${x * 40}px,${y * 40}px)`
    } else if (e.pointerId === look.id) {
      turn(e.clientX - look.x, e.clientY - look.y, e.pointerType === 'touch' ? 0.0052 : 0.0034)
      look.x = e.clientX
      look.y = e.clientY
    }
  }
  canvas.onpointerup = canvas.onpointercancel = e => {
    if (e.pointerId === stick.id) {
      Object.assign(stick, { id: null, dx: 0, dy: 0 })
      $('stick').classList.remove('live')
    }
    if (e.pointerId === look.id) {
      look.id = null
      const held = (performance.now() - look.t) / 1000,
        still = Math.hypot(e.clientX - look.sx, e.clientY - look.sy) < 9
      if (
        e.type === 'pointerup'
        && (look.aimed || (still && e.button === 0 && (e.pointerType === 'touch' || refused)))
      )
        throwAt(e, held)
      look.aimed = false
    }
  }
  const throwAt = (e, held) => {
    const d = cam.position.clone()
    if (locked()) d.set(0, 0, -1).applyQuaternion(cam.quaternion)
    else
      d.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2, 0.5)
        .unproject(cam)
        .sub(cam.position)
        .normalize()
    A.toss(d, held)
  }
  canvas.oncontextmenu = e => e.preventDefault()
  addEventListener('blur', () => {
    stick.id = look.id = null
    stick.dx = stick.dy = 0
    $('stick').classList.remove('live')
  })
  document.addEventListener('pointerlockchange', () => {
    mouse.reset()
    look.id = null
    body.classList.toggle('locked', locked())
    if (started && !touch) A.note(locked() ? '' : 'Click the scene to look around again')
  })
  addEventListener('keydown', e => {
    if (
      !started
      && (e.code === 'Enter' || e.code === 'KeyW')
      && A.ready
      && e.target.tagName !== 'BUTTON'
      && e.target.tagName !== 'SELECT'
    )
      start()
  })
  const full = $('full')
  if (!document.documentElement.requestFullscreen) full.hidden = true
  full.onclick = () => {
    document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen().catch(() => {})
    full.blur()
  }
  let last = 0
  const quiet = v => {
    $('sound').setAttribute('aria-pressed', v)
    $('sound').textContent = v ? 'Sound on' : 'Sound off'
    $('sound').blur()
  }
  $('sound').onclick = () => {
    const on = $('sound').getAttribute('aria-pressed') !== 'true'
    A.sound?.set(on)
    quiet(on)
  }
  A.input = dt => {
    if (!started) {
      const t = matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : (performance.now() - t0) / 1000
      cam.rotation.y = yaw + 0.022 * Math.sin(t * 0.16)
      cam.rotation.x = pitch + 0.007 * Math.sin(t * 0.11)
      return null
    }
    const k = 1 - Math.exp(-dt * 32)
    cam.rotation.y += (yaw - cam.rotation.y) * k
    cam.rotation.x += (pitch - cam.rotation.x) * k
    const steps = Math.floor(A.stride / 0.73)
    if (steps !== last) {
      last = steps
      A.onStep?.()
    }
    return { dx: stick.dx, dz: stick.dy, fast: Math.hypot(stick.dx, stick.dy) > 0.96 }
  }
}
