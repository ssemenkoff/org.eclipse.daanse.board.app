<!--
Copyright (c) 2026 Contributors to the Eclipse Foundation.

This program and the accompanying materials are made
available under the terms of the Eclipse Public License 2.0
which is available at https://www.eclipse.org/legal/epl-2.0/

SPDX-License-Identifier: EPL-2.0

Contributors:
    Smart City Jena
-->

<script setup lang="ts">
/**
 * One drawing on screen: handed to ECharts, or to a three.js view for the
 * cube and for flows in layers, and kept the size of its box.
 *
 * The widget holds one of these, or one per cell of a chart repeated; each
 * period of a timeline is a new drawing for the same chart, which ECharts
 * then moves to rather than draws afresh.
 */
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { goingOn, homeOf, shapeOf, SPATIAL, type Drawing, type Look, type Opened, type Option, type Problem } from './drawing'
import { createChart, type Chart } from './echarts'
import type { CubeView } from './cube-view'
import type { LayersView } from './layers-view'
import { PICTURED, type Pictured } from './picture'

const props = defineProps<{
  drawing: Drawing
  look: Look
  /** Said in place of a drawing that has a problem; empty while there is nothing to say yet. */
  problemText?: string
}>()

const emit = defineEmits<{
  click: [params: { name?: string; value?: unknown }]
  rightClick: [params: { name?: string; value?: unknown }]
}>()

const problem = computed<Problem | undefined>(() => ('problem' in props.drawing ? props.drawing.problem : undefined))
const isCube = computed(() => 'cube' in props.drawing)
const isLayers = computed(() => 'layers' in props.drawing)

const canvas = ref<HTMLElement>()
const viewHost = ref<HTMLElement>()
const chart = shallowRef<Chart>()

/*
 * A three.js view is made when its kind is first asked for and let go when
 * another kind is: WebGL contexts are few. three.js is fetched only then,
 * as its own chunk - a board without one never loads it.
 */
type View = { kind: 'cube'; view: CubeView } | { kind: 'layers'; view: LayersView }
let view: View | undefined
let viewLoading: Promise<void> | undefined
let unmounted = false

function startView(kind: View['kind']): Promise<void> {
  viewLoading ??= (kind === 'cube'
    ? import('./cube-view').then(({ createCubeView }) => ({ kind, view: createCubeView(viewHost.value!) }) as View)
    : import('./layers-view').then(({ createLayersView }) => ({ kind, view: createLayersView(viewHost.value!) }) as View)
  )
    .then((made) => {
      if (unmounted || !viewHost.value) {
        made.view.dispose()
        return
      }
      view = made
      made.view.on('click', (params) => emit('click', params))
      made.view.on('contextmenu', (params) => emit('rightClick', params))
    })
    .catch((error) => console.warn('The visual widget could not start its 3D view', error))
    .finally(() => (viewLoading = undefined))
  return viewLoading
}

function dropView() {
  view?.view.dispose()
  view = undefined
}

/** The kind and the shape last drawn: a new kind or shape starts from nothing, a new value of the same moves to it. */
let drawnKind: string | undefined
let drawnShape: string | undefined
let drawnHome: string | undefined
let drawnBranched: string | undefined
/* Of the option the chart holds, which may be older than the drawing it was last given. */
let drawnOpened: Opened | undefined

function showView(drawing: Drawing) {
  if ('cube' in drawing && view?.kind === 'cube') view.view.show(drawing.cube)
  else if ('layers' in drawing && view?.kind === 'layers') view.view.show(drawing.layers)
}

function render() {
  const now = props.drawing
  const wanted = 'cube' in now ? 'cube' : 'layers' in now ? 'layers' : undefined
  if (wanted) {
    drawnKind = wanted
    if (view && view.kind !== wanted) dropView()
    if (view) showView(now)
    else void startView(wanted).then(() => showView(props.drawing))
    return
  }
  dropView()
  if (!chart.value || !('option' in now)) return
  const kind = props.look.kind
  // A tooltip left standing would name what the new answer has at the old place, until the mouse moves.
  chart.value.dispatchAction({ type: 'hideTip' })
  const shape = shapeOf(now.option)
  /*
   * A branch opened in one of these is closed by any new option, even the
   * same one again - which is what a source asked every few seconds gives.
   */
  // The language is not in the option - its numbers are written by functions, which no text of it holds.
  const branched = kind === 'sunburst' || kind === 'treemap' ? props.look.locale + JSON.stringify(now.option) : undefined
  if (branched !== undefined && kind === drawnKind && branched === drawnBranched) return
  drawnBranched = branched
  drawnOpened = now.opened
  const home = JSON.stringify(homeOf(props.look))
  // Read back only where there is a place to keep: it copies all the chart holds.
  const placed = kind === drawnKind && (kind === 'race' || SPATIAL.has(kind))
  const option = placed ? goingOn(now.option, chart.value.getOption() as Option, home === drawnHome) : now.option
  chart.value.setOption(option, { notMerge: kind !== drawnKind || shape !== drawnShape || kind === 'race' })
  drawnKind = kind
  drawnShape = shape
  drawnHome = home
}

watch(() => props.drawing, () => nextTick(render))

/* A double click brings a 3D camera back to where it started; the three.js views do the same by themselves. */
function home() {
  if (chart.value && SPATIAL.has(props.look.kind) && 'option' in props.drawing) {
    chart.value.setOption({ grid3D: { viewControl: homeOf(props.look) } })
  }
}

/* For a picture of the widget: this chart as it stands. */
const pictures = inject(PICTURED, undefined)
let pictured: Pictured | undefined
function canvasOf(scale: number): HTMLCanvasElement | undefined {
  if (problem.value) return undefined
  if (!isCube.value && !isLayers.value) {
    // A WebGL layer is copied as it is on screen; asked for finer than that, ECharts leaves it out.
    const ratio = SPATIAL.has(props.look.kind) ? Math.min(scale, window.devicePixelRatio || 1) : scale
    return chart.value?.renderToCanvas({ pixelRatio: ratio })
  }
  view?.view.paint()
  return viewHost.value?.querySelector('canvas') ?? undefined
}

let resizing: ResizeObserver | undefined
let charting: ResizeObserver | undefined

onMounted(() => {
  if (canvas.value) pictures?.add((pictured = { element: canvas.value, canvas: canvasOf }))
  if (viewHost.value) {
    resizing = new ResizeObserver(() => view?.view.resize())
    resizing.observe(viewHost.value)
  }
  if (canvas.value) {
    try {
      chart.value = createChart(canvas.value)
      chart.value.on('click', (params) => emit('click', params))
      chart.value.on('contextmenu', (params) => emit('rightClick', params))
      // A branch opened has other rings than the whole: told of them, the drawing cuts its labels to fit, and is written anew.
      chart.value.on('sunburstRootToNode', (params) => {
        const node = (params as { targetNode?: { depth: number; height: number; getValue(): number } }).targetNode
        if (!node || !drawnOpened) return
        drawnOpened(node.depth > 0 ? node.height + 1 : node.height - 1, Number(node.getValue()))
        // The piece clicked is lit and all others dimmed; written anew like that, they stayed so with the mouse long gone.
        chart.value?.dispatchAction({ type: 'downplay' })
        chart.value?.resize({ animation: { duration: 750 } })
      })
      charting = new ResizeObserver(() => chart.value?.resize())
      charting.observe(canvas.value)
    } catch (error) {
      // No WebGL - an old machine, a locked-down browser: the 2D kinds still have a chance next time.
      console.warn('The visual widget could not start its chart', error)
    }
  }
  render()
})

onBeforeUnmount(() => {
  unmounted = true
  if (pictured) pictures?.delete(pictured)
  resizing?.disconnect()
  charting?.disconnect()
  dropView()
  chart.value?.dispose()
  chart.value = undefined
})
</script>

<template>
  <div class="visual__chart">
    <div
      ref="canvas"
      class="visual__canvas"
      :class="{ 'visual__canvas--hidden': problem || isCube || isLayers }"
      @contextmenu.prevent
      @dblclick="home"
    />
    <div ref="viewHost" class="visual__canvas" :class="{ 'visual__canvas--hidden': !isCube && !isLayers }" @contextmenu.prevent />
    <p v-if="problem && problemText" class="visual__problem">{{ problemText }}</p>
  </div>
</template>

<style scoped>
.visual__chart {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

.visual__canvas {
  position: absolute;
  inset: 0;
}

.visual__canvas--hidden {
  visibility: hidden;
}

.visual__problem {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 1rem;
  text-align: center;
  font-size: 0.875rem;
  opacity: 0.7;
}
</style>
