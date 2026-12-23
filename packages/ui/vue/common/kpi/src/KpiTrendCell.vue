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
    <td>
        <template v-if="standing === null">-</template>
        <template v-else-if="trendVisualType === 'Chart'">
            <span>
                {{ { good: '📈', even: '➖', bad: '📉' }[standing] }}
            </span>
        </template>
        <template v-else-if="trendVisualType === 'Emoji'">
            <span>
                {{ { good: '😊', even: '😐', bad: '☹️' }[standing] }}
            </span>
        </template>
        <template v-else-if="trendVisualType === 'Arrow'">
            <span>
                {{ { good: '⬆️', even: '➡️', bad: '⬇️' }[standing] }}
            </span>
        </template>
        <template v-else>
            <DChip :tone="({ good: 'ok', even: 'warn', bad: 'err' } as const)[standing]" numeric>{{ trendValue }}</DChip>
        </template>
    </td>
</template>

<script lang="ts" setup>
import { DChip } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import { computed, inject } from 'vue'
import { numberOf, standingOf } from './kpiValue'

const props = defineProps<{
    trend: any
}>()

const trendValue = computed(() => numberOf(props.trend))
const standing = computed(() => standingOf(props.trend))

const trendVisualType = inject('trendVisualType', 'badge') as 'Badge' | 'Chart' | 'Emoji' | 'Arrow'
</script>
