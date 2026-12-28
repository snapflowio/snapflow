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
	Sandbox,
	SandboxSecretBindingSet,
	Secret,
} from '@snapflow/api-client';

interface SandboxSecretsCardProps {
	sandbox: Sandbox;
	bindingSet: SandboxSecretBindingSet;
	secrets: readonly Secret[];
	canWrite: boolean;
	blockedReason: string | null;
}
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import * as z from 'zod';
import { IdempotentSubmission } from '#lib/api/client/api-client.ts';
import { replaceSandboxSecretBindingsMutationOptions } from '#lib/api/secrets.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FormCard from '#lib/components/form/form-card.svelte';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import {
	hasOutdatedBinding,
	secretBindingEntries,
	secretBindingRowsSchema,
	secretsHint,
	toSecretBindings,
} from '#lib/features/sandboxes/lib/sandbox-secrets.ts';

let {
	sandbox,
	bindingSet,
	secrets,
	canWrite,
	blockedReason,
}: SandboxSecretsCardProps = $props();

const submission = new IdempotentSubmission();
const save = createMutation(() =>
	replaceSandboxSecretBindingsMutationOptions(submission)
);

const form = createAppForm(() => ({
	defaultValues: {
		resourceVersion: bindingSet.resourceVersion,
		bindings: secretBindingEntries(bindingSet.bindings, secrets),
	},
	validationLogic: revalidateLogic(),
	validators: {
		onDynamic: z.object({
			resourceVersion: z.number(),
			bindings: secretBindingRowsSchema(secrets, sandbox.env),
		}),
	},
	onSubmit: async ({ value, formApi }) => {
		await submitMutation(async () => {
			const saved = await save.mutateAsync({
				sandboxId: sandbox.id,
				resourceVersion: value.resourceVersion,
				bindings: toSecretBindings(value.bindings, secrets),
			});
			formApi.reset({
				resourceVersion: saved.resourceVersion,
				bindings: secretBindingEntries(saved.bindings, secrets),
			});
		});
	},
}));
</script>

<form.AppForm>
	<FormCard
		title="Secret variables"
		description="Variables whose value comes from a secret of your organization. Saving pins the current version of each secret."
		body="padded"
		footerNote={blockedReason ?? undefined}
		canSave={canWrite && blockedReason === null}
		saveUnchanged={hasOutdatedBinding(bindingSet.bindings, secrets)}
		onsubmit={formSubmitHandler(form)}
	>
		<form.AppField name="bindings">
			{#snippet children(field)}
				<field.KeyValueField
					label="Linked secrets"
					keyPlaceholder="VARIABLE"
					valuePlaceholder="secret name"
					hint={secretsHint(secrets)}
				/>
			{/snippet}
		</form.AppField>
	</FormCard>
</form.AppForm>
