<!--
Copyright (c) 2025 Contributors to the Eclipse Foundation.

This program and the accompanying materials are made
available under the terms of the Eclipse Public License 2.0
which is available at https://www.eclipse.org/legal/epl-2.0/

SPDX-License-Identifier: EPL-2.0

Contributors:
    Smart City Jena
-->
<script lang="ts" setup>
import { useDatasourceRepository, useEObject, useTranslation, VariableWrapper } from 'org.eclipse.daanse.board.app.ui.vue.composables'
import { inject, toRefs, ref, watch, computed, provide, onMounted, onUnmounted } from 'vue';
import { useRoute } from 'vue-router';
import { useVariableRepository } from "org.eclipse.daanse.board.app.ui.vue.composables"
import { KpiTable } from 'org.eclipse.daanse.board.app.ui.vue.common.kpi';

const { wrapParameters } = useVariableRepository();

const props = defineProps<{ datasourceId: string, config: any, id?: string }>();
const { datasourceId, config, id: widgetId } = toRefs(props);

/*
 * The settings, watched rather than read off the prop.
 *
 * Widget.config is an attribute, not a containment, so the adapter the
 * wrapper holds on the widget never hears a write inside this object - and
 * the wrapper hands this component the same instance on every change, which
 * is not a prop change Vue acts on. A setting changed in the open dialog
 * reached the table only once the dialog was reopened (#1203). The reads go
 * through `settings`; the writes still go to `config`.
 */
const settings = useEObject<KpiTableSettings>(() => config.value)

import { identifiers } from 'org.eclipse.daanse.board.app.lib.core'
import type { TinyEmitter } from 'tiny-emitter';
import { EventActionsRegistry, EVENT_ACTIONS_REGISTRY } from 'org.eclipse.daanse.board.app.lib.api.events';
import { KpiTableWidgetInterface } from './api/KpiTableWidgetInterface';
import type { KpiTableSettings } from './gen/KpiTableSettings';

const eventBus = inject<TinyEmitter>(identifiers.TINY_EMITTER)!;
const actionsRegistry = inject<EventActionsRegistry>(EVENT_ACTIONS_REGISTRY)!;

const route = useRoute();
const pageId = (route.params.pageid as string) || '';

class KpiTableWidgetApi extends KpiTableWidgetInterface {
    refresh(): void {
        update(datasourceId.value, datasourceId.value);
    }
}
const api = new KpiTableWidgetApi();
defineExpose<KpiTableWidgetInterface>(api);

onUnmounted(() => { if (widgetId?.value) actionsRegistry.unregisterInstance(widgetId.value); });

const emitClick = () => {
    if (!widgetId?.value) return;
    eventBus.emit('widget:KpiTableWidget:click', {
        type: 'widget:KpiTableWidget:click',
        widgetId: widgetId.value,
        payload: { widgetId: widgetId.value, timestamp: Date.now() }
    });
};

const emitRightClick = () => {
    if (!widgetId?.value) return;
    eventBus.emit('widget:KpiTableWidget:right_click', {
        type: 'widget:KpiTableWidget:right_click',
        widgetId: widgetId.value,
        payload: { widgetId: widgetId.value, timestamp: Date.now() }
    });
};
const data = ref(null as any);

watch(datasourceId, (newVal, oldVal) => {
    update(newVal, oldVal);
})

onMounted(() => {
    if (widgetId?.value) actionsRegistry.registerInstance(widgetId.value, api, 'KpiTableWidget', pageId);
    if (!config.value) return;
    const upgradeFields: Record<string, string> = {
        headerBackground: 'var(--color-raised)'
    };

    for (const [key, defaultVal] of Object.entries(upgradeFields)) {
        const current = config.value[key];
        let valToUse = current;
        if (Array.isArray(current)) {
          valToUse = current[0] || defaultVal;
        }

        if (valToUse === undefined || valToUse === null) {
            config.value[key] = new VariableWrapper(defaultVal);
        } else if (valToUse instanceof VariableWrapper) {
            // Good
        } else if (typeof valToUse === 'object' && 'value' in valToUse) {
            const v = new VariableWrapper(valToUse.value);
            if ('variable' in valToUse) v.variable = valToUse.variable;
            config.value[key] = v;
        } else {
            config.value[key] = new VariableWrapper(valToUse);
        }
    }
});

const {
    headerBackground
} = wrapParameters({
    headerBackground: computed(() => (settings.value?.headerBackground as any)?.value || 'var(--color-raised)'),
});

const statusVisualType = computed(() => {
    const val = settings.value?.statusVisualType;
    return Array.isArray(val) ? val[0] || 'Badge' : (val || 'Badge');
});
const trendVisualType = computed(() => {
    const val = settings.value?.trendVisualType;
    return Array.isArray(val) ? val[0] || 'Badge' : (val || 'Badge');
});

provide('statusVisualType', statusVisualType);
provide('trendVisualType', trendVisualType);
const { t } = useTranslation('tableKpi')
const { update, error } = useDatasourceRepository(datasourceId, 'DataTable', data)

const parsedTableData = computed(() => {
    // A list of indicators; the answer of any other source - a table of rows - holds none.
    if (!Array.isArray(data.value)) return null;

    let result = data.value;

    if (!(settings.value?.showFolders ?? false)) {
        result = flattenFolders(result);
    }

    if (!(settings.value?.showParentChild ?? false)) {
        result = flattenParentChild(result);
    }

    return result;
});

function flattenFolders(items: any[]): any[] {
    const flattened: any[] = [];

    function extractItems(items: any[]) {
        items.forEach(item => {
            if (item.type === 'Folder') {
                // Extract all children from folder
                extractItems(item.children || []);
            } else {
                flattened.push(item);
            }
        });
    }

    extractItems(items);
    return flattened;
}

/* Every indicator on one level of its folder, the parents before their children. Folders stay, at any depth. */
function flattenParentChild(items: any[]): any[] {
    return items.flatMap(item => {
        const below = flattenParentChild(item.children ?? []);
        return item.type === 'Folder' ? [{ ...item, children: below }] : [{ ...item, children: [] }, ...below];
    });
}

</script>
<template>
    <div class="w-full h-full" @click="emitClick" @contextmenu.prevent="emitRightClick">
        <p v-if="error" class="note note--err" role="alert">{{ t('Widget.failed', { error }) }}</p>
        <p v-else-if="data && !parsedTableData?.length" class="note" role="status">{{ t('Widget.noKpis') }}</p>
        <KpiTable v-else :tableData="parsedTableData ?? []" :headerBackground="headerBackground || undefined" />
    </div>
</template>

<style scoped>
.note {
    margin: 12px;
    font-size: var(--text-sm);
    color: var(--color-dim);
}

.note--err {
    color: var(--color-err);
}

.filters {
    display: grid;
    grid-template-columns: 1fr 1fr 1fr 1fr;
    gap: 1rem;
    padding: 1rem;
    flex-grow: 0;
}

.table_container {
    display: flex;
    flex-direction: column;
    height: 100%;
}

.table_container .pagination {
    flex-grow: 0;
    padding: 1rem;
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    justify-items: center;
    align-items: end;
}

.table_container .pagination .page_input {
    justify-self: start;
}

.table_container .table {
    flex-grow: 1;
    flex-shrink: 1;
}

.loading {
    display: flex;
    height: 100%;
}
</style>
