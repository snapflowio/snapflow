<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import LayoutGrid from '@lucide/svelte/icons/layout-grid';
import List from '@lucide/svelte/icons/list';
import IconButton from '#lib/components/ui/icon-button.svelte';
import { CollectionView } from './collection-view.ts';

interface CollectionViewToggleProps {
	view: CollectionView;
	onChange: (view: CollectionView) => void;
}

let { view, onChange }: CollectionViewToggleProps = $props();
</script>

{#if view === CollectionView.Table}
	<IconButton
		size="md"
		label="Grid view"
		icon={LayoutGrid}
		onclick={() => onChange(CollectionView.Grid)}
	/>
{:else}
	<IconButton
		size="md"
		label="List view"
		icon={List}
		onclick={() => onChange(CollectionView.Table)}
	/>
{/if}
