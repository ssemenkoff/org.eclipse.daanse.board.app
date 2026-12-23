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
        <template v-else-if="statusVisualType === 'Lights'">
            <span>
                {{ { good: '🟢', even: '🟡', bad: '🛑' }[standing] }}
            </span>
        </template>
        <template v-else-if="statusVisualType === 'Emoji'">
            <span>
                {{ { good: '😊', even: '😐', bad: '☹️' }[standing] }}
            </span>
        </template>
        <template v-else>
            <DChip :tone="({ good: 'ok', even: 'warn', bad: 'err' } as const)[standing]" numeric>{{ statusValue }}</DChip>
        </template>
    </td>
</template>

<script lang="ts" setup>
import { DChip } from 'org.eclipse.daanse.board.app.ui.vue.controls'
import { computed, inject } from 'vue'
import { numberOf, standingOf } from './kpiValue'

const props = defineProps<{
    status: any
}>()

const statusValue = computed(() => numberOf(props.status))
const standing = computed(() => standingOf(props.status))

const statusVisualType = inject('statusVisualType', 'badge') as 'Badge' | 'Lights' | 'Emoji'
</script>
