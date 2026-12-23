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
import { ref, computed, inject } from "vue";
import { DModal, DTable, DButton } from "org.eclipse.daanse.board.app.ui.vue.controls";
import { useTranslation } from "org.eclipse.daanse.board.app.ui.vue.composables";
import { columnLabel, drillthroughStatement, tabularColumns, tabularRows } from "org.eclipse.daanse.board.app.lib.datasource.xmla";

const { t } = useTranslation("xmla");

const props = defineProps<{
    cubeName: string;
    propertiesRows?: any[];
    propertiesCols?: any[];
}>();

const isOpened = ref(false);
const generatedMdx = ref("");
const drillthroughItems = ref<any[]>([]);
/* All the server names, not those of the first row: a row leaves out what it has no value for. */
const columns = ref<string[]>([]);
const isDrillthroughLoading = ref(false);
const failed = ref(false);

const tableColumns = computed(() => {
    if (drillthroughItems.value.length === 0) return [];
    return columns.value.map(key => ({ key, label: columnLabel(key) }));
});

const datasource = inject<any>('datasource');

const open = async (cell: any, pivotData: any, sliceMembers: string[] = []) => {
    if (!pivotData || !cell) return;

    const rowOffset = props.propertiesRows?.length || 0;
    const colOffset = props.propertiesCols?.length || 0;

    const rowTuple = pivotData.rows?.[cell.j - rowOffset] || [];
    const colTuple = pivotData.columns?.[cell.i - colOffset] || [];

    const members = [...[...rowTuple, ...colTuple].map((m: any) => m.UName).filter(Boolean), ...sliceMembers];

    isOpened.value = true;
    isDrillthroughLoading.value = true;
    failed.value = false;
    drillthroughItems.value = [];

    try {
        const ds = datasource?.value;
        if (!ds) {
            throw new Error("Active datasource is not available in this context.");
        }

        generatedMdx.value = drillthroughStatement({
            // The one that ran: what the cell on screen came from.
            statement: ds.queryDetails?.()[0]?.statement ?? '',
            members,
            cube: props.cubeName,
        });

        const connection = ds.getConnection ? ds.getConnection() : null;
        if (!connection) {
            throw new Error("XMLA connection could not be retrieved from the active datasource.");
        }

        const api = await connection.getApi();
        if (!api) {
            throw new Error("XMLA SOAP API client is not configured.");
        }

        const rawResponse = await api.getDrillthroughMDX(generatedMdx.value);

        const rows = tabularRows(rawResponse);
        columns.value = tabularColumns(rawResponse, rows, generatedMdx.value);
        drillthroughItems.value = rows;
    } catch (err: any) {
        console.error("Drillthrough fetch error:", err);
        failed.value = true;
    } finally {
        isDrillthroughLoading.value = false;
    }
};

defineExpose({ open });
</script>

<template>
  <DModal v-model="isOpened" :title="t('PivotTable.drillthroughTitle')" size="lg">
    <div class="drillthrough">
      <p v-if="isDrillthroughLoading" class="drillthrough__state" role="status">{{ t('PivotTable.drillthroughLoading') }}</p>
      <p v-else-if="failed" class="drillthrough__state">{{ t('PivotTable.drillthroughFailed') }}</p>
      <DTable v-else :items="drillthroughItems" :columns="tableColumns" :empty="t('PivotTable.drillthroughEmpty')" />
    </div>
    <template #actions>
      <DButton @click="isOpened = false">{{ t('PivotTable.close') }}</DButton>
    </template>
  </DModal>
</template>

<style scoped>
.drillthrough {
  max-height: 60vh;
  overflow: auto;
}

.drillthrough__state {
  padding: 1.5rem;
  text-align: center;
  color: var(--color-dim);
}
</style>
