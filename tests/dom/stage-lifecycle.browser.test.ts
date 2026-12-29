import { afterEach, expect, test, vi } from 'vitest'
import { director } from '../../src/features/descent/lib/director'
import { createStage } from '../../src/features/stage/lib/engine'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function clock() {
  vi.useFakeTimers({ toFake: ['performance', 'requestAnimationFrame', 'cancelAnimationFrame'] })
}

test('the map waits for cover and loading, then returns only once the page arrives', async () => {
  clock()
  const onCover = vi.fn()
  const onLift = vi.fn()
  const start = vi.fn()
  const leave = vi.fn()
  const unmount = director.mount(
    document.createElement('canvas'),
    { onAct: vi.fn(), onMeters: vi.fn(), onLift, onCover },
    { still: false, first: 'off' }
  )

  try {
    director.pull(0.5, 120)
    vi.advanceTimersByTime(96)
    expect(onLift.mock.lastCall?.[0]).toBeGreaterThan(0)
    director.release()
    vi.advanceTimersByTime(900)
    expect(director.act).toBe('off')
    expect(onCover).not.toHaveBeenCalled()
    director.dive('/esplora')
    director.dive('/ignored')
    const quiet = director.quiet()
    vi.advanceTimersByTime(500)
    expect(onCover).not.toHaveBeenCalled()
    director.report(0.5)
    vi.advanceTimersByTime(3500)
    expect(director.act).toBe('wait')
    await quiet
    expect(onCover.mock.calls).toEqual([['/esplora']])
    director.open(start)
    expect(start).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1600)
    expect(start).toHaveBeenCalledOnce()
    expect(director.act).toBe('off')
    director.onLeave(leave)
    director.setTheme('dark')
    director.climb('/')
    director.climb('/ignored')
    vi.advanceTimersByTime(4000)
    expect(leave).toHaveBeenCalledOnce()
    expect(onCover.mock.calls).toEqual([['/esplora'], ['/']])
    expect(director.act).toBe('up')
    director.arrive()
    vi.advanceTimersByTime(1100)
    expect(director.act).toBe('off')
    expect(onLift).toHaveBeenLastCalledWith(0)
  } finally {
    director.onLeave(null)
    director.setTheme('light')
    unmount()
  }
})

test.each([true, false])(
  'the canvas survives a failed portrait and stops drawing on disposal, still=%s',
  async (still) => {
    clock()
    vi.spyOn(HTMLImageElement.prototype, 'decode').mockRejectedValueOnce(new Error('portrait unavailable'))
    const canvas = document.createElement('canvas')
    const main = document.createElement('main')
    main.append(canvas)
    document.body.append(main)
    const painted = () => canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data.some(Boolean)

    try {
      const stage = await createStage({
        canvas,
        front: document.createElement('canvas'),
        webgl: undefined,
        theme: 'light',
        word: 'Marco',
        skills: [13, 13, 11, 4, 5],
        still,
      })

      try {
        stage.setTheme('dark')
        stage.setWord('Test')

        for (const type of ['pointermove', 'pointerdown', 'pointerup', 'click']) {
          canvas.dispatchEvent(
            new PointerEvent(type, { bubbles: true, clientX: 120, clientY: 100, detail: 1, pointerType: 'mouse' })
          )
        }

        vi.advanceTimersByTime(600)
        expect(painted()).toBe(true)
      } finally {
        stage.dispose()
      }

      vi.advanceTimersByTime(200)
      expect(painted()).toBe(false)
    } finally {
      main.remove()
    }
  }
)
