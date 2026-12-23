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
/*
 * Where the panes' edges are, kept across sessions. Sizes are pixels of the
 * pane on the edge's near side; a pane never gets narrower than MIN, so a
 * dragged-away pane can always be dragged back - and never so wide that the
 * edge it is dragged by leaves the window, on this screen or a smaller one.
 */

import { onScopeDispose, reactive, watch } from 'vue'
import { readStored, writeStored } from './storage'

export interface PaneSizes {
  left: number
  right: number
  bottom: number
  inspector: number
}

const DEFAULTS: PaneSizes = { left: 280, right: 400, bottom: 260, inspector: 220 }
export const MIN_PANE = 120

const between = (value: number, most: number) => Math.round(Math.max(MIN_PANE, Math.min(value, most)))

/** The sizes the window has room for, leaving the editor in the middle its own minimum. */
export function fitted(sizes: PaneSizes, width = window.innerWidth, height = window.innerHeight): PaneSizes {
  const left = between(sizes.left, width - 3 * MIN_PANE)
  return {
    left,
    right: between(sizes.right, width - left - 2 * MIN_PANE),
    bottom: between(sizes.bottom, height - 2 * MIN_PANE),
    inspector: between(sizes.inspector, height - 2 * MIN_PANE),
  }
}

/** A pane dragged by its edge: it is the one that stops, its neighbours keep their size. */
export function resized(sizes: PaneSizes, pane: 'left' | 'right' | 'bottom', by: number, width = window.innerWidth, height = window.innerHeight): number {
  const most = {
    left: width - sizes.right - 2 * MIN_PANE,
    right: width - sizes.left - 2 * MIN_PANE,
    bottom: height - 2 * MIN_PANE,
  }
  return between(sizes[pane] + by, most[pane])
}

export function usePaneSizes() {
  const stored = readStored<Partial<PaneSizes>>('layout', {})
  const sizes = reactive<PaneSizes>(fitted({ ...DEFAULTS, ...stored }))
  // A window made smaller keeps every edge in reach; the stored widths come from any window.
  const refit = () => Object.assign(sizes, fitted(sizes))
  window.addEventListener('resize', refit)
  onScopeDispose(() => window.removeEventListener('resize', refit))
  watch(sizes, value => writeStored('layout', { ...value }), { deep: true })
  return sizes
}
