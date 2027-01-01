<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const PLACEMENT_KIND_LABEL: Readonly<Record<PlacementKind, string>> = {
	[PlacementKind.Flexible]: 'Any matching machine',
	[PlacementKind.Pinned]: 'Specific machine',
};
</script>

<script lang="ts">
import { PlacementKind } from '@snapflow/api-client';
import SettingsCopyRow from '#lib/components/settings/settings-copy-row.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SandboxPageFrame from '#lib/features/sandboxes/components/sandbox-page-frame.svelte';
import { SandboxPage } from '#lib/features/sandboxes/lib/sandbox-routes.ts';
import { getSandboxDetail } from '#lib/features/sandboxes/state/sandbox-detail.svelte.ts';
import CurrentMachineCard from '#lib/features/workloads/components/placement/current-machine-card.svelte';
import SandboxMoveCard from './sandbox-move-card.svelte';

const detail = getSandboxDetail();
const sandbox = $derived(detail.sandbox);
</script>

<SandboxPageFrame page={SandboxPage.Placement}>
	<CurrentMachineCard
		description="Where the sandbox runs now."
		machineId={detail.machineId}
		machine={detail.machine}
		location={sandbox.location}
		runtime={sandbox.machineRuntime}
	>
		{#if sandbox.placement}
			<SettingsRow label="Placement">
				{PLACEMENT_KIND_LABEL[sandbox.placement.kind]}
			</SettingsRow>
		{/if}
		{#if detail.machineId}
			<SettingsCopyRow
				label="Machine ID"
				value={detail.machineId}
				copyLabel="Copy machine ID"
			/>
		{/if}
	</CurrentMachineCard>
	{#if detail.canWrite}
		<SandboxMoveCard />
	{/if}
</SandboxPageFrame>
