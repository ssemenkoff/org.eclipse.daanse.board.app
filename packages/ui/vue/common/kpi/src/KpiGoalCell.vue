<!--
Copyright (c) 2025 Contributors to the Eclipse Foundation.

This program and the accompanying materials are made
available under the terms of the Eclipse Public License 2.0
which is available at https://www.eclipse.org/legal/epl-2.0/

SPDX-License-Identifier: EPL-2.0

Contributors:
    Smart City Jena
-->
<template>
  <td class="number">
    <span>{{ formattedGoal }}</span>
  </td>
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import { numberOf } from './kpiValue'
import { useFormat } from 'org.eclipse.daanse.board.app.ui.vue.composables'

const props = defineProps<{
  goal: any
}>()
const format = useFormat()

const formattedGoal = computed(() => {
  if (props.goal == null) return '-'
  const number = numberOf(props.goal)
  return number === null ? String(props.goal) : format.number(number)
})
</script>
