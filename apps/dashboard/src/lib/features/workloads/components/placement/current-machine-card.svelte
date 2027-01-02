<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type {
	Location,
	MachineFull,
	PlacedMachineRuntime,
	PublicLocation,
} from '@snapflow/api-client';
import type { Snippet } from 'svelte';

interface CurrentMachineCardProps {
	description: string;
	machineId: string | null;
	machine: MachineFull | null;
	location: Location | PublicLocation | null | undefined;
	runtime: PlacedMachineRuntime | null;
	children?: Snippet;
}
</script>

<script lang="ts">
import SectionCard from '#lib/components/detail/section-card.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import { isolationCopy } from '#lib/features/listings/lib/listing-format.ts';
import { formatLocation } from '#lib/features/locations/lib/location-format.ts';
import { machineHref } from '#lib/features/machines/lib/machine-routes.ts';
import { workloadMachineLabel } from '#lib/features/workloads/lib/workload-machine.ts';

let {
	description,
	machineId,
	machine,
	location,
	runtime,
	children,
}: CurrentMachineCardProps = $props();

const machineLabel = $derived(workloadMachineLabel(machineId, machine));
const locationText = $derived(formatLocation(location));
const isolation = $derived(
	runtime ? isolationCopy(runtime.containerIsolation) : null
);
</script>

<SectionCard title="Current machine" {description} body="flush">
	<SettingsRows>
		<SettingsRow label="Machine">
			{#if machine}
				<a
					href={machineHref(machine.id)}
					class="min-w-0 truncate rounded-sm text-link outline-none focus-visible:focus-ring"
				>
					{machineLabel}
				</a>
			{:else}
				{machineLabel}
			{/if}
		</SettingsRow>
		{#if locationText}
			<SettingsRow label="Location">{locationText}</SettingsRow>
		{/if}
		{#if isolation}
			<SettingsRow label="Isolation" info={isolation.info}>
				{isolation.label}
			</SettingsRow>
		{/if}
		{@render children?.()}
	</SettingsRows>
</SectionCard>
