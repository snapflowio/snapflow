<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Snippet } from 'svelte';
import type { HeaderAction } from '#lib/components/page/header-actions.ts';
import type { MachinePage } from '#lib/features/machines/lib/machine-routes.ts';

interface MachinePageFrameProps {
	page: MachinePage;
	actions?: readonly HeaderAction[];
	children: Snippet;
}
</script>

<script lang="ts">
import HeaderActionCluster from '#lib/components/page/header-action-cluster.svelte';
import ResourcePageFrame from '#lib/components/resource/resource-page-frame.svelte';
import { MACHINE_PAGE_META } from '#lib/features/machines/lib/machine-navigation.ts';
import { getMachineDetail } from '#lib/features/machines/state/machine-detail.svelte.ts';

let { page, actions = [], children }: MachinePageFrameProps = $props();

const detail = getMachineDetail();
const meta = $derived(MACHINE_PAGE_META[page]);
</script>

{#snippet pageActions()}
	<HeaderActionCluster size="compact" {actions} />
{/snippet}

<ResourcePageFrame
	label={meta.label}
	description={meta.description}
	name={detail.machine.name}
	actions={pageActions}
	{children}
/>
