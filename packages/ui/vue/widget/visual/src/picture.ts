/*********************************************************************
 * Copyright (c) 2026 Contributors to the Eclipse Foundation.
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 *
 * Contributors:
 *   Smart City Jena
 **********************************************************************/

/**
 * A widget as one picture. It may be a dozen charts side by side, a 3D
 * view with its names in HTML over it, or two tables: so what is on screen
 * is painted part by part - the grounds, the charts, then the words - each
 * where it stands and cut where its box is.
 */

import type { InjectionKey } from 'vue'

/** One chart on screen: where it stands, and how it draws itself. */
export interface Pictured {
  element: HTMLElement
  /** Undefined while there is nothing drawn. */
  canvas(scale: number): HTMLCanvasElement | undefined
}

/** The charts of one widget; each adds itself while it is on screen. */
export const PICTURED: InjectionKey<Set<Pictured>> = Symbol('visual charts')

/** What is there to be used, not to be looked at. */
const CONTROLS = 'button, select, input, .compare__bar, .visual__timeline, .visual__hint'

const SCALE = 2

interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

const cut = (a: Box, b: Box): Box => ({
  left: Math.max(a.left, b.left),
  top: Math.max(a.top, b.top),
  right: Math.min(a.right, b.right),
  bottom: Math.min(a.bottom, b.bottom),
})
const clear = (colour: string) => !colour || colour === 'transparent' || /,\s*0\)$/.test(colour)

/** The ground the widget stands on: a PNG without one is unreadable on a page of the other brightness. */
function groundOf(element: HTMLElement): string {
  for (let at: HTMLElement | null = element; at; at = at.parentElement) {
    const colour = getComputedStyle(at).backgroundColor
    if (!clear(colour)) return colour
  }
  return '#fff'
}

/** A text as it is wrapped on screen, line by line. */
function linesOf(node: Node): { text: string; left: number; middle: number }[] {
  const lines: { text: string; left: number; middle: number }[] = []
  const range = document.createRange()
  for (const word of node.textContent!.matchAll(/\S+/g)) {
    range.setStart(node, word.index)
    range.setEnd(node, word.index + word[0].length)
    const at = range.getBoundingClientRect()
    const middle = at.top + at.height / 2
    const line = lines[lines.length - 1]
    if (line && Math.abs(line.middle - middle) < at.height / 2) line.text += ` ${word[0]}`
    else lines.push({ text: word[0], left: at.left, middle })
  }
  return lines
}

/** A scale's bar: the one gradient the widget draws in HTML, from the bottom up. */
function gradientOf(context: CanvasRenderingContext2D, image: string, rect: Box): CanvasGradient | undefined {
  const colours = /^linear-gradient\(to top,/.test(image) ? image.match(/rgba?\([^)]*\)/g) : null
  if (!colours || colours.length < 2) return undefined
  const gradient = context.createLinearGradient(0, rect.bottom, 0, rect.top)
  colours.forEach((colour, at) => gradient.addColorStop(at / (colours.length - 1), colour))
  return gradient
}

/** @param note what a control says that the picture has to say too: the period a film stands at. */
export function pictureOf(root: HTMLElement, charts: Iterable<Pictured>, note = ''): HTMLCanvasElement | undefined {
  const origin = root.getBoundingClientRect()
  const picture = document.createElement('canvas')
  picture.width = Math.round(origin.width * SCALE)
  picture.height = Math.round(origin.height * SCALE)
  const context = picture.getContext('2d')
  if (!context || !picture.width || !picture.height) return undefined
  context.scale(SCALE, SCALE)
  context.translate(-origin.left, -origin.top)
  context.fillStyle = groundOf(root)
  context.fillRect(origin.left, origin.top, origin.width, origin.height)

  const within = (box: Box, paint: () => void) => {
    if (box.right <= box.left || box.bottom <= box.top) return
    context.save()
    context.beginPath()
    context.rect(box.left, box.top, box.right - box.left, box.bottom - box.top)
    context.clip()
    paint()
    context.restore()
  }
  const words: (() => void)[] = []
  const walk = (element: Element, clip: Box) => {
    if (element.matches(CONTROLS)) return
    const style = getComputedStyle(element)
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return
    const rect = element.getBoundingClientRect()
    if (element !== root && !clear(style.backgroundColor)) {
      within(clip, () => {
        context.fillStyle = style.backgroundColor
        context.fillRect(rect.left, rect.top, rect.width, rect.height)
      })
    }
    const gradient = gradientOf(context, style.backgroundImage, rect)
    if (gradient) {
      within(clip, () => {
        context.fillStyle = gradient
        context.fillRect(rect.left, rect.top, rect.width, rect.height)
      })
    }
    const inner = style.overflow && style.overflow !== 'visible' ? cut(clip, rect) : clip
    for (const node of element.childNodes) {
      if (node instanceof Element) walk(node, inner)
      else if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
        const lines = linesOf(node)
        words.push(() =>
          within(inner, () => {
            context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
            context.fillStyle = style.color
            context.textBaseline = 'middle'
            for (const line of lines) context.fillText(line.text, line.left, line.middle)
          }),
        )
      }
    }
  }
  walk(root, origin)
  for (const chart of charts) {
    const drawn = chart.canvas(SCALE)
    const box = chart.element.getBoundingClientRect()
    if (drawn && box.width && box.height) within(cut(origin, box), () => context.drawImage(drawn, box.left, box.top, box.width, box.height))
  }
  words.forEach((write) => write())
  if (note) {
    const style = getComputedStyle(root)
    context.font = `600 13px ${style.fontFamily}`
    context.fillStyle = style.color
    context.textBaseline = 'bottom'
    context.textAlign = 'center'
    context.fillText(note, (origin.left + origin.right) / 2, origin.bottom - 8, origin.width - 16)
  }
  return picture
}
