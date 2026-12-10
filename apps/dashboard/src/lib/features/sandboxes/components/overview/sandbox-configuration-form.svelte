<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { SandboxMode } from '@snapflow/api-client';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import type { SettledEach } from '#lib/api/client/settle-each.ts';
import { toastSettled } from '#lib/api/errors/show-api-error.ts';
import {
	resizeSandboxMutationOptions,
	type SandboxLifecycleChange,
	sandboxLabelsMutationOptions,
	sandboxLifecyclePolicyMutationOptions,
} from '#lib/api/sandboxes/sandboxes.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import { keyValueRecord } from '#lib/components/form/key-value-rows.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import ChipModalBody from '#lib/components/ui/chip-modal/chip-modal-body.svelte';
import ChipModalFooter from '#lib/components/ui/chip-modal/chip-modal-footer.svelte';
import {
	type ConfigurationMode,
	type ConfigurationValues,
	configurationSchema,
	configurationValues,
	EDIT_AUTO_ARCHIVE_OPTIONS,
	EDIT_AUTO_DELETE_OPTIONS,
	EDIT_AUTO_STOP_OPTIONS,
	integer,
	positiveNumber,
} from '#lib/features/sandboxes/lib/sandbox-configuration.ts';
import { getSandboxDetail } from '#lib/features/sandboxes/state/sandbox-detail.svelte.ts';

const DEFAULT_MODE: ConfigurationMode = 'resources';
const MINIMUM_DELETE_MINUTES = 1;
const LIFECYCLE_UPDATED_MESSAGE = 'Lifecycle policy updated';

interface SandboxConfigurationFormProps {
	mode: ConfigurationMode | null;
	onSaved: () => void;
}

let { mode, onSaved }: SandboxConfigurationFormProps = $props();

const detail = getSandboxDetail();
const resize = createMutation(() =>
	resizeSandboxMutationOptions(detail.sandbox.id)
);
const lifecycle = createMutation(() =>
	sandboxLifecyclePolicyMutationOptions(detail.sandbox.id)
);
const labels = createMutation(() =>
	sandboxLabelsMutationOptions(detail.sandbox.id)
);
const ephemeral = $derived(detail.sandbox.mode === SandboxMode.Ephemeral);

function changedInterval(
	value: string,
	baseline: string,
	label: string
): number | undefined {
	return value === baseline ? undefined : integer(value, label);
}

async function submitLifecycle(value: ConfigurationValues): Promise<boolean> {
	const baseline = configurationValues('lifecycle', detail.sandbox);
	let settled: SettledEach<SandboxLifecycleChange>;
	try {
		settled = await lifecycle.mutateAsync({
			autoStop: changedInterval(
				value.autoStop,
				baseline.autoStop,
				'Auto-stop interval'
			),
			autoArchive: changedInterval(
				value.autoArchive,
				baseline.autoArchive,
				'Auto-archive interval'
			),
			autoDelete: ephemeral
				? undefined
				: changedInterval(
						value.autoDelete,
						baseline.autoDelete,
						'Auto-delete interval'
					),
		});
	} catch {
		return false;
	}
	toastSettled(settled, LIFECYCLE_UPDATED_MESSAGE);
	return settled.failed.length === 0;
}

function submitConfiguration(value: ConfigurationValues): Promise<boolean> {
	if (value.mode === 'resources') {
		return submitMutation(() =>
			resize.mutateAsync({
				cpu: positiveNumber(value.cpu, 'CPU'),
				memory: positiveNumber(value.memory, 'Memory'),
				disk: positiveNumber(value.disk, 'Disk'),
			})
		);
	}
	if (value.mode === 'lifecycle') {
		return submitLifecycle(value);
	}
	return submitMutation(() =>
		labels.mutateAsync({ labels: keyValueRecord(value.labels) })
	);
}

const form = createAppForm(() => ({
	defaultValues: configurationValues(mode ?? DEFAULT_MODE, detail.sandbox),
	validationLogic: revalidateLogic(),
	validators: { onDynamic: configurationSchema },
	onSubmit: async ({ value }) => {
		if (await submitConfiguration({ ...value, mode: mode ?? value.mode })) {
			onSaved();
		}
	},
}));
</script>

{#snippet submitAction()}
	<form.AppForm>
		<form.SubmitButton disabled={detail.pending}> Save </form.SubmitButton>
	</form.AppForm>
{/snippet}

<form class="contents" novalidate onsubmit={formSubmitHandler(form)}>
	<ChipModalBody>
		{#if mode === 'resources'}
			<form.AppField name="cpu">
				{#snippet children(field)}
					<field.TextField label="CPU" type="number" />
				{/snippet}
			</form.AppField>
			<form.AppField name="memory">
				{#snippet children(field)}
					<field.TextField label="Memory (GiB)" type="number" />
				{/snippet}
			</form.AppField>
			<form.AppField name="disk">
				{#snippet children(field)}
					<field.TextField label="Disk (GiB)" type="number" />
				{/snippet}
			</form.AppField>
		{/if}
		{#if mode === 'lifecycle'}
			<form.AppField name="autoStop">
				{#snippet children(field)}
					<field.DurationField
						label="Stop after inactivity"
						options={EDIT_AUTO_STOP_OPTIONS}
						hint="Stopped sandboxes are not charged for compute."
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="autoArchive">
				{#snippet children(field)}
					<field.DurationField
						label="Archive after stopping"
						options={EDIT_AUTO_ARCHIVE_OPTIONS}
						hint="Frees runtime resources. Longest retention is set by your deployment."
					/>
				{/snippet}
			</form.AppField>
			{#if ephemeral}
				<p class="text-(--text-muted) text-sm">
					Ephemeral sandboxes are deleted when they stop.
				</p>
			{:else}
				<form.AppField name="autoDelete">
					{#snippet children(field)}
						<field.DurationField
							label="Delete after stopping"
							options={EDIT_AUTO_DELETE_OPTIONS}
							minimum={MINIMUM_DELETE_MINUTES}
							hint="Deletion is permanent."
						/>
					{/snippet}
				</form.AppField>
			{/if}
		{/if}
		{#if mode === 'labels'}
			<form.AppField name="labels">
				{#snippet children(field)}
					<field.KeyValueField
						label="Labels"
						keyPlaceholder="label"
						valuePlaceholder="value"
					/>
				{/snippet}
			</form.AppField>
		{/if}
	</ChipModalBody>
	<ChipModalFooter primaryAction={submitAction} />
</form>
