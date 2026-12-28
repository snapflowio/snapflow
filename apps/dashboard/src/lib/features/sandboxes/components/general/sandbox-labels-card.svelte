<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import { sandboxLabelsMutationOptions } from '#lib/api/sandboxes/sandbox-lifecycle.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FormCard from '#lib/components/form/form-card.svelte';
import {
	keyValueEntries,
	keyValueRecord,
} from '#lib/components/form/key-value-rows.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import { sandboxLabelsSchema } from '#lib/features/sandboxes/lib/sandbox-configuration.ts';
import { getSandboxDetail } from '#lib/features/sandboxes/state/sandbox-detail.svelte.ts';

const detail = getSandboxDetail();
const save = createMutation(() =>
	sandboxLabelsMutationOptions(detail.sandbox.id)
);

const form = createAppForm(() => ({
	defaultValues: { labels: keyValueEntries(detail.sandbox.labels) },
	validationLogic: revalidateLogic(),
	validators: { onDynamic: sandboxLabelsSchema },
	onSubmit: async ({ value, formApi }) => {
		const labels = keyValueRecord(value.labels);
		const saved = await submitMutation(() => save.mutateAsync({ labels }));
		if (saved) formApi.reset({ labels: keyValueEntries(labels) });
	},
}));
</script>

<form.AppForm>
	<FormCard
		title="Labels"
		description="Find and filter sandboxes by their labels."
		body="padded"
		canSave={detail.canWrite && !detail.pending}
		onsubmit={formSubmitHandler(form)}
	>
		<form.AppField name="labels">
			{#snippet children(field)}
				<field.KeyValueField
					label="Assigned labels"
					keyPlaceholder="label"
					valuePlaceholder="value"
				/>
			{/snippet}
		</form.AppField>
	</FormCard>
</form.AppForm>
