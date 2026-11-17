import { Fragment, useLayoutEffect, useRef } from 'react'
import './affiliates-parade.css'

// Ported from the supplied affiliates-parade project; use Proovd's existing
// GSAP instance so this screen does not install a second motion runtime.
type Variables = Record<string, unknown>
type Cleanup = () => void
type ParadeGsap = {
  set: (target: unknown, vars: Variables) => unknown
  to: (target: unknown, vars: Variables) => unknown
  quickSetter: (target: unknown, property: string, unit?: string) => (value: number) => void
  context: (callback: () => void | Cleanup, scope: HTMLElement) => { revert: Cleanup }
  matchMedia: () => {
    add: (query: string, callback: () => void | Cleanup) => unknown
    revert: Cleanup
  }
}

export interface ParadeImage { src: string; alt?: string }
interface ParadeProps {
  lines?: string[]
  images?: ParadeImage[]
  ctaLabel?: string
  onCtaClick: () => void
  mode?: 'autoplay' | 'scroll'
  options?: Partial<typeof DEFAULTS>
}
interface Geometry {
  width: number
  laneY: number
  chars: { cx: number; hw: number; up: boolean; top: number; bottom: number }[]
  imgW: number
  imgH: number
  clear: number
  spread: number
}

/*
  "Parting letters parade"
  ------------------------
  Images travel right → left through the gap between the two headline lines.
  Each one scales up as it reaches the centre and shrinks away as it leaves,
  and the letters above / below its path lift and drop just enough to let it pass.

  Everything is driven by a single progress value (0 → 1):
    - mode="scroll"   → progress follows the scrollbar (section is pinned)
    - mode="autoplay" → progress is tweened on a loop (no scrolling needed)
*/

const DEFAULTS = {
  stagger: 0.5, // when the next image starts, as a fraction of one image's trip (0.5 = enters as the previous one reaches the centre)
  linger: 0.35, // 0–0.9: slows each image down around the middle of the screen
  scrollPerImage: 0.42, // viewport heights of scrolling per image (scroll mode)
  secondsPerImage: 0.8, // seconds per image (autoplay mode)
  startDelay: 0.25, // seconds before the first pass (autoplay mode)
  pauseBetweenLoops: 1.6, // seconds the headline rests, fully readable, before the parade repeats (autoplay mode)
  ctaFollow: 0.3, // how much of the second line's drop the button below it takes, 0–1 ("a bit": ~15px on a laptop)
  clearance: 0.24, // gap kept between the image and the letters, in em of the headline
  spread: 1.3, // how far sideways the parting fades out, in em of the headline
  scrub: 0.5, // scroll smoothing in seconds (true = no smoothing)
}

// Keep common ligatures in one piece so "affiliates" keeps its ﬃ shape after splitting.
const GLYPHS = /ffi|ffl|ff|fi|fl|[\s\S]/gu

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

export default function PartingLettersParade({
  lines = ['You’re about to choose from', 'your 6 affiliates!'],
  images = [],
  ctaLabel = 'Take me to matches',
  onCtaClick,
  mode = 'scroll',
  options,
}: ParadeProps) {
  const root = useRef<HTMLElement>(null)
  const opts = { ...DEFAULTS, ...options }

  useLayoutEffect(() => {
    const scope = root.current
    const { gsap, ScrollTrigger } = window as unknown as {
      gsap?: ParadeGsap
      ScrollTrigger?: { refresh: () => void }
    }
    if (!scope || !gsap) return

    const context = gsap.context(() => {
      const stage = scope.querySelector<HTMLElement>('.affiliates-parade__stage')
      const lineEls = Array.from(scope.querySelectorAll<HTMLElement>('.affiliates-parade__line'))
      const charEls = Array.from(scope.querySelectorAll<HTMLElement>('.affiliates-parade__char'))
      const imgEls = Array.from(scope.querySelectorAll<HTMLElement>('.affiliates-parade__img'))
      const ctaEl = scope.querySelector<HTMLElement>('.affiliates-parade__cta')
      if (!stage || !imgEls.length || lineEls.length < 2) return

      const ctx2d = document.createElement('canvas').getContext('2d')
      if (!ctx2d) return
      // Lines before the lane move up, lines after it move down.
      const laneAfter = Math.floor(lineEls.length / 2)
      const units = (imgEls.length - 1) * opts.stagger + 1 // length of the whole parade in "image trips"
      const state = { p: 0 }

      const setCharY = charEls.map((el) => gsap.quickSetter(el, 'y', 'px'))
      // The button rides the second line's drop a little, so it moves with the parade rather than sitting still under it.
      const setCtaY = ctaEl ? gsap.quickSetter(ctaEl, 'y', 'px') : () => {}
      const setImg = imgEls.map((el) => {
        const sx = gsap.quickSetter(el, 'scaleX')
        const sy = gsap.quickSetter(el, 'scaleY')
        return {
          x: gsap.quickSetter(el, 'x', 'px'),
          y: gsap.quickSetter(el, 'y', 'px'),
          scale: (v: number) => {
            sx(v)
            sy(v)
          },
        }
      })
      gsap.set(imgEls, { xPercent: -50, yPercent: -50, scale: 0 })

      // ---- geometry (re-measured on resize / font load) -------------------
      let geo: Geometry | null = null

      const measure = () => {
        gsap.set(charEls, { y: 0 })
        const sr = stage.getBoundingClientRect()
        const fs = parseFloat(getComputedStyle(lineEls[0]).fontSize)

        // Real ink box of each line: baseline from a zero-size marker, ascent/descent from canvas.
        const lineBoxes = lineEls.map((lineEl) => {
          const baseline = lineEl.querySelector('.affiliates-parade__baseline')!.getBoundingClientRect().bottom - sr.top
          const cs = getComputedStyle(lineEl)
          ctx2d.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
          const m = ctx2d.measureText(lineEl.textContent ?? '')
          return { top: baseline - m.actualBoundingBoxAscent, bottom: baseline + m.actualBoundingBoxDescent }
        })

        const laneY = (lineBoxes[laneAfter - 1].bottom + lineBoxes[laneAfter].top) / 2

        const chars = charEls.map((el) => {
          const r = el.getBoundingClientRect()
          const line = Number(el.dataset.line)
          return {
            cx: r.left + r.width / 2 - sr.left,
            hw: r.width / 2,
            up: line < laneAfter,
            top: lineBoxes[line].top,
            bottom: lineBoxes[line].bottom,
          }
        })

        geo = {
          width: sr.width,
          laneY,
          chars,
          imgW: imgEls[0].offsetWidth,
          imgH: imgEls[0].offsetHeight,
          clear: opts.clearance * fs,
          spread: opts.spread * fs,
        }
      }

      // ---- draw one frame for progress p ----------------------------------
      const render = (p: number) => {
        state.p = p
        if (!geo) return
        const { width, laneY, chars, imgW, imgH, clear, spread } = geo
        const T = p * units
        const twoPi = Math.PI * 2

        const live: { x: number; hw: number; hh: number }[] = []
        imgEls.forEach((_, i) => {
          const t = clamp(T - i * opts.stagger, 0, 1) // this image's own 0 → 1 trip
          const scale = t === 0 || t === 1 ? 0 : Math.sin(Math.PI * t) // completely hidden at each end
          const eased = t + (opts.linger * Math.sin(twoPi * t)) / twoPi // faster at the edges, slower in the middle
          const x = width * (1 - eased) // right → left
          setImg[i].x(x)
          setImg[i].y(laneY)
          setImg[i].scale(scale)
          if (scale > 0.001) live.push({ x, hw: (imgW * scale) / 2, hh: (imgH * scale) / 2 })
        })

        let drop = 0
        for (let c = 0; c < chars.length; c++) {
          const ch = chars[c]
          let dy = 0
          for (const img of live) {
            // 1 while the letter overlaps the image horizontally, fading to 0 over `spread`
            const dist = Math.max(0, Math.abs(ch.cx - img.x) - img.hw - ch.hw)
            const f = 1 - smoothstep(0, spread, dist)
            if (f <= 0) continue
            if (ch.up) {
              const need = ch.bottom - (laneY - img.hh - clear)
              if (need > 0) dy = Math.min(dy, -need * f)
            } else {
              const need = laneY + img.hh + clear - ch.top
              if (need > 0) dy = Math.max(dy, need * f)
            }
          }
          setCharY[c](dy)
          if (dy > drop) drop = dy
        }
        setCtaY(drop * opts.ctaFollow)
      }

      const refresh = () => {
        measure()
        render(state.p)
      }

      // ---- drive progress ---------------------------------------------------
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        let active = true
        refresh()
        const ro = new ResizeObserver(refresh)
        ro.observe(stage)
        ro.observe(scope.querySelector('.affiliates-parade__title')!) // re-measure if the headline size/spacing changes
        // re-measure once web fonts arrive (and if a font swaps in later)
        const onFonts = () => {
          if (!active) return
          refresh()
          ScrollTrigger?.refresh()
        }
        document.fonts?.ready.then(onFonts)
        document.fonts?.addEventListener('loadingdone', onFonts)

        if (mode === 'autoplay') {
          gsap.to(state, {
            p: 1,
            duration: imgEls.length * opts.secondsPerImage,
            ease: 'none',
            repeat: -1,
            delay: opts.startDelay,
            repeatDelay: opts.pauseBetweenLoops,
            onUpdate: () => render(state.p),
          })
        } else {
          gsap.to(state, {
            p: 1,
            ease: 'none',
            onUpdate: () => render(state.p),
            scrollTrigger: {
              trigger: scope,
              start: 'top top',
              end: () => `+=${window.innerHeight * imgEls.length * opts.scrollPerImage}`,
              pin: true,
              scrub: opts.scrub,
              anticipatePin: 1,
              invalidateOnRefresh: true,
            },
          })
        }

        return () => {
          active = false
          ro.disconnect()
          document.fonts?.removeEventListener('loadingdone', onFonts)
          gsap.set(charEls, { y: 0 })
          gsap.set(imgEls, { scale: 0 })
          if (ctaEl) gsap.set(ctaEl, { y: 0 })
        }
      })

      return () => mm.revert()
    }, scope)
    return () => context.revert()
  }, [lines.join('\n'), images.length, mode, opts.stagger, opts.linger, opts.scrollPerImage,
    opts.secondsPerImage, opts.startDelay, opts.pauseBetweenLoops, opts.ctaFollow, opts.clearance, opts.spread, opts.scrub])

  return (
    <section className="affiliates-parade" ref={root} data-page-stage>
      <div className="affiliates-parade__stage">
        <div className="affiliates-parade__content">
          <h1 className="affiliates-parade__title" aria-label={lines.join(' ')}>
            {lines.map((line, li) => (
              <span className="affiliates-parade__line" key={li} aria-hidden="true">
                <span className="affiliates-parade__baseline" />
                {line.split(' ').map((word, wi, words) => (
                  <Fragment key={wi}>
                    <span className="affiliates-parade__word">
                      {word.match(GLYPHS)?.map((glyph, gi) => (
                        <span className="affiliates-parade__char" data-line={li} key={gi}>
                          {glyph}
                        </span>
                      ))}
                    </span>
                    {wi < words.length - 1 && ' '}
                  </Fragment>
                ))}
              </span>
            ))}
          </h1>

          <button type="button" className="affiliates-parade__cta" onClick={onCtaClick}>
            {ctaLabel}
          </button>
        </div>

        <div className="affiliates-parade__track" aria-hidden="true">
          {images.map((img, i) => (
            <figure className="affiliates-parade__img" key={i}>
              <img src={img.src} alt={img.alt ?? ''} draggable="false" />
            </figure>
          ))}
        </div>
      </div>
    </section>
  )
}
