<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { SandboxCreation } from '#lib/features/sandboxes/state/sandbox-creation.svelte.ts';

const MINIMUM_RETENTION_MINUTES = 1;
const DOCKER_NEEDS_NO_GPU = 'Docker is not available with a GPU.';
const DOCKER_NEEDS_VIRTUAL_MACHINE =
	'Docker does not work on a machine with container isolation.';
</script>

<script lang="ts">
import { GuestCapability, WorkloadMode } from '@snapflow/api-client';
import {
	AUTO_ARCHIVE_OPTIONS,
	AUTO_DELETE_OPTIONS,
	AUTO_STOP_OPTIONS,
	SANDBOX_CAPABILITY_OPTIONS,
} from '#lib/features/sandboxes/lib/create/create-sandbox-options.ts';

let { creation }: { creation: SandboxCreation } = $props();

const form = $derived(creation.form);
const persistent = $derived(creation.values.mode === WorkloadMode.Standard);
const dockerBlockedReason = $derived.by(() => {
	if (creation.usesGpu) return DOCKER_NEEDS_NO_GPU;
	return creation.isolatesWithContainers
		? DOCKER_NEEDS_VIRTUAL_MACHINE
		: undefined;
});
const dockerChosen = $derived(
	creation.values.capabilities.includes(GuestCapability.Docker)
);
const capabilityOptions = $derived(
	SANDBOX_CAPABILITY_OPTIONS.map((option) =>
		option.value === GuestCapability.Docker &&
		dockerBlockedReason &&
		!dockerChosen
			? { ...option, disabled: true, disabledReason: dockerBlockedReason }
			: option
	)
);
const capabilityHint = $derived(
	dockerBlockedReason && dockerChosen
		? `${dockerBlockedReason} Remove it or choose another machine.`
		: dockerBlockedReason
);
</script>

<form.AppField name="autoStopInterval">
	{#snippet children(field)}
		<field.DurationField
			label="Stop after inactivity"
			options={AUTO_STOP_OPTIONS}
			hint="Stopped sandboxes are not charged for compute."
		/>
	{/snippet}
</form.AppField>
<form.AppField name="autoArchiveInterval">
	{#snippet children(field)}
		<field.DurationField
			label="Archive after stopping"
			options={AUTO_ARCHIVE_OPTIONS}
			minimum={MINIMUM_RETENTION_MINUTES}
			hint="Frees runtime resources."
		/>
	{/snippet}
</form.AppField>
{#if persistent}
	<form.AppField name="autoDeleteInterval">
		{#snippet children(field)}
			<field.DurationField
				label="Delete after stopping"
				options={AUTO_DELETE_OPTIONS}
				minimum={MINIMUM_RETENTION_MINUTES}
				hint="Deletion is permanent."
			/>
		{/snippet}
	</form.AppField>
{/if}
<form.AppField name="capabilities">
	{#snippet children(field)}
		<field.MultiSelectField
			label="Capabilities"
			options={capabilityOptions}
			hint={capabilityHint}
			placeholder="None"
		/>
	{/snippet}
</form.AppField>
