<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { DISPLAY_NAME_MAX_LENGTH } from '@snapflow/schemas/common/constants/display-name.constants';
import {
	DEFAULT_SNAPSHOT_LABEL,
	MODE_OPTIONS,
} from '#lib/features/sandboxes/lib/create/create-sandbox-options.ts';
import { SOURCE } from '#lib/features/sandboxes/lib/create/create-sandbox-schema.ts';
import type { SandboxCreation } from '#lib/features/sandboxes/state/sandbox-creation.svelte.ts';

const DEFAULT_SNAPSHOT_OPTION = {
	label: DEFAULT_SNAPSHOT_LABEL,
	value: '',
};
</script>

<script lang="ts">
import SandboxTargetField from '#lib/features/sandboxes/components/sandbox-target-field.svelte';
import {
	JOIN_NETWORK_DESCRIPTION,
	JOIN_NETWORK_LABEL,
} from '#lib/features/sandboxes/lib/sandbox-environment.ts';
import CpuClassField from '#lib/features/workloads/components/cpu-class-field.svelte';
import RentalTypeField from '#lib/features/workloads/components/rental-type-field.svelte';
import ResourceSizeFields from '#lib/features/workloads/components/resource-size-fields.svelte';

let { creation }: { creation: SandboxCreation } = $props();

const form = $derived(creation.form);
const offersGpu = $derived(creation.gpuAvailable);
const snapshotOptions = $derived([
	DEFAULT_SNAPSHOT_OPTION,
	...creation.availableSnapshots.map((snapshot) => ({
		label: snapshot.name,
		value: snapshot.name,
	})),
]);
const snapshotHint = $derived.by(() => {
	const snapshot = creation.selectedSnapshot;
	return snapshot
		? `${snapshot.imageName ?? snapshot.name} · ${snapshot.cpu} vCPU · ${snapshot.mem} GiB memory`
		: undefined;
});
</script>

<form.AppField name="name">
	{#snippet children(field)}
		<field.TextField
			label="Name (optional)"
			placeholder="Generated if empty"
			maxlength={DISPLAY_NAME_MAX_LENGTH}
		/>
	{/snippet}
</form.AppField>
<form.AppField name="environmentId">
	{#snippet children()}
		<SandboxTargetField
			projectId={creation.values.projectId}
			onProjectChange={(projectId) =>
				form.setFieldValue('projectId', projectId)}
		/>
	{/snippet}
</form.AppField>
{#if creation.values.environmentId}
	<form.AppField name="joinEnvironmentNetwork">
		{#snippet children(field)}
			<field.SwitchField
				label={JOIN_NETWORK_LABEL}
				description={JOIN_NETWORK_DESCRIPTION}
			/>
		{/snippet}
	</form.AppField>
{/if}
{#if creation.values.source === SOURCE.SNAPSHOT}
	<form.AppField name="snapshot">
		{#snippet children(field)}
			<field.SelectField
				label="Snapshot"
				options={snapshotOptions}
				placeholder={DEFAULT_SNAPSHOT_OPTION.label}
				hint={snapshotHint}
			/>
		{/snippet}
	</form.AppField>
{:else}
	<form.AppField name="image">
		{#snippet children(field)}
			<field.TextField
				label="Image"
				placeholder="ubuntu:24.04"
				hint="Use a fixed tag or digest, not :latest."
			/>
		{/snippet}
	</form.AppField>
	<div class="grid grid-cols-1 gap-x-3 gap-y-6 sm:grid-cols-3">
		<ResourceSizeFields>
			{#snippet field(name, control)}
				<form.AppField {name}>
					{#snippet children()}
						{@render control()}
					{/snippet}
				</form.AppField>
			{/snippet}
		</ResourceSizeFields>
	</div>
	{#if offersGpu}
		<form.AppField name="gpu">
			{#snippet children(field)}
				<field.SwitchField label="GPU" />
			{/snippet}
		</form.AppField>
		{#if creation.values.gpu}
			<form.AppField name="gpuType">
				{#snippet children(field)}
					<field.SelectField
						label="GPU model"
						options={creation.gpuOptions}
						searchable
					/>
				{/snippet}
			</form.AppField>
		{/if}
	{/if}
{/if}
{#if creation.usesGpu && !creation.joinsNetwork && !creation.rentsWholeMachine}
	<form.AppField name="interruptible">
		{#snippet children()}
			<RentalTypeField />
		{/snippet}
	</form.AppField>
{/if}
{#if !creation.usesGpu}
	<form.AppField name="cpuClass">
		{#snippet children()}
			<CpuClassField />
		{/snippet}
	</form.AppField>
{/if}
<form.AppField name="mode">
	{#snippet children(field)}
		<field.SelectField label="Type" options={MODE_OPTIONS} />
	{/snippet}
</form.AppField>
