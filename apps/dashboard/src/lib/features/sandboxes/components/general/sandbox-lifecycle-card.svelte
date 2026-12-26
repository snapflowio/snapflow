<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const MINIMUM_DELETE_MINUTES = 1;
const LIFECYCLE_UPDATED_MESSAGE = 'Lifecycle policy updated';
const EPHEMERAL_NOTE = 'Temporary sandboxes are deleted when they stop.';

function changedInterval(value: string, baseline: string): number | undefined {
	return value === baseline ? undefined : Number(value);
}
</script>

<script lang="ts">
import { WorkloadMode } from '@snapflow/api-client';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import type { SettledEach } from '#lib/api/client/settle-each.ts';
import { toastSettled } from '#lib/api/errors/show-api-error.ts';
import {
	type SandboxLifecycleChange,
	sandboxLifecyclePolicyMutationOptions,
} from '#lib/api/sandboxes/sandbox-lifecycle.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FormCard from '#lib/components/form/form-card.svelte';
import { formSubmitHandler } from '#lib/components/form/submit.ts';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import {
	EDIT_AUTO_ARCHIVE_OPTIONS,
	EDIT_AUTO_DELETE_OPTIONS,
	EDIT_AUTO_STOP_OPTIONS,
	type SandboxLifecycleForm,
	sandboxLifecycleForm,
	sandboxLifecycleSchema,
	sandboxLifecycleValues,
} from '#lib/features/sandboxes/lib/sandbox-configuration.ts';
import { getSandboxDetail } from '#lib/features/sandboxes/state/sandbox-detail.svelte.ts';

const detail = getSandboxDetail();
const save = createMutation(() =>
	sandboxLifecyclePolicyMutationOptions(detail.sandbox.id)
);
const ephemeral = $derived(detail.sandbox.mode === WorkloadMode.Ephemeral);

async function saveLifecycle(value: SandboxLifecycleForm): Promise<boolean> {
	const { baseline } = value;
	let settled: SettledEach<SandboxLifecycleChange>;
	try {
		settled = await save.mutateAsync({
			autoStop: changedInterval(value.autoStop, baseline.autoStop),
			autoArchive: changedInterval(value.autoArchive, baseline.autoArchive),
			autoDelete: ephemeral
				? undefined
				: changedInterval(value.autoDelete, baseline.autoDelete),
		});
	} catch {
		return false;
	}
	toastSettled(settled, LIFECYCLE_UPDATED_MESSAGE);
	return settled.failed.length === 0;
}

const form = createAppForm(() => ({
	defaultValues: sandboxLifecycleForm(sandboxLifecycleValues(detail.sandbox)),
	validationLogic: revalidateLogic(),
	validators: { onDynamic: sandboxLifecycleSchema },
	onSubmit: async ({ value, formApi }) => {
		if (await saveLifecycle(value)) formApi.reset(sandboxLifecycleForm(value));
	},
}));
</script>

<form.AppForm>
	<FormCard
		title="Lifecycle"
		description="Choose when the sandbox stops, archives and deletes itself."
		footerNote={ephemeral ? EPHEMERAL_NOTE : undefined}
		canSave={detail.canWrite && !detail.pending}
		onsubmit={formSubmitHandler(form)}
	>
		<SettingsRows>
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
			{#if !ephemeral}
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
		</SettingsRows>
	</FormCard>
</form.AppForm>
