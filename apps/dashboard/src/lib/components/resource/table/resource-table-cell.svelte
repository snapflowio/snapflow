<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" generics="TData extends RowData">
import { type Cell, FlexRender, type RowData } from '@tanstack/svelte-table';
import Checkbox from '#lib/components/ui/checkbox/checkbox.svelte';
import {
	RESOURCE_TABLE_CLASS,
	RESOURCE_TABLE_SELECT_KEY,
	resourceCellPaddingClass,
} from './resource-table.ts';
import {
	type ResourceTableFeatures,
	resourceColumnLayout,
} from './resource-table-model.ts';
import type { ResourceTableState } from './resource-table-state.svelte.ts';

interface ResourceTableCellProps {
	cell: Cell<ResourceTableFeatures, TData>;
	label: string;
	tableState: ResourceTableState<TData>;
}

let { cell, label, tableState }: ResourceTableCellProps = $props();

const layout = $derived(resourceColumnLayout(cell.column));
const selectable = $derived(cell.row.getCanSelect());

function handleKeydown(event: KeyboardEvent) {
	if (event.key !== RESOURCE_TABLE_SELECT_KEY) return;
	event.preventDefault();
	tableState.toggleRowSelection(event, cell.row.id);
}
</script>

{#if layout.variant === 'selection'}
	<td
		data-row-select=""
		class={[
			'flex items-center justify-center py-2 pl-4',
			selectable && 'cursor-pointer',
		]}
	>
		<Checkbox
			size="sm"
			aria-label={`Select ${label}`}
			checked={cell.row.getIsSelected()}
			disabled={!selectable}
			onclick={(event) => event.preventDefault()}
			onkeydown={handleKeydown}
		/>
	</td>
{:else}
	<td class={[RESOURCE_TABLE_CLASS.cell, resourceCellPaddingClass(layout)]}>
		<FlexRender {cell} />
	</td>
{/if}
