<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Sandbox } from '@snapflow/api-client';

export type SandboxEnvironmentTarget = Pick<
	Sandbox,
	'environmentId' | 'id' | 'joinEnvironmentNetwork' | 'name' | 'project'
>;

interface SandboxEnvironmentModalProps {
	sandbox: SandboxEnvironmentTarget;
}

const TITLE = 'Change environment';
const MOVED_NOTE =
	'The sandbox keeps running on its machine. Open SSH access ends, and its costs count towards the new place from now on.';
const UNCHANGED_NOTE = 'The sandbox keeps running on its machine.';
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import { setSandboxEnvironmentMutationOptions } from '#lib/api/sandboxes/sandbox-lifecycle.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import SandboxTargetField from '#lib/features/sandboxes/components/sandbox-target-field.svelte';
import {
	JOIN_NETWORK_DESCRIPTION,
	JOIN_NETWORK_LABEL,
	sandboxEnvironmentFormSchema,
	sandboxEnvironmentValues,
	toSandboxEnvironment,
} from '#lib/features/sandboxes/lib/sandbox-environment.ts';

let { sandbox }: SandboxEnvironmentModalProps = $props();

const modal = useModal();

const change = createMutation(() => setSandboxEnvironmentMutationOptions());
const form = createAppForm(() => ({
	defaultValues: sandboxEnvironmentValues(sandbox),
	validationLogic: revalidateLogic(),
	validators: { onDynamic: sandboxEnvironmentFormSchema },
	onSubmit: async ({ value }) => {
		const changed = await submitMutation(() =>
			change.mutateAsync({
				sandboxId: sandbox.id,
				body: toSandboxEnvironment(value),
			})
		);
		if (changed) modal.settle();
	},
}));
const values = form.useSelector((state) => state.values);
const pristine = form.useSelector((state) => state.isDefaultValue);
const moves = $derived(
	toSandboxEnvironment(values.current).environmentId !== sandbox.environmentId
);

modal.guard({
	pending: () => change.isPending,
	dirty: () => !pristine.current,
});
</script>

<ModalHeader>{TITLE}</ModalHeader>
<form class="contents" novalidate onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<p class="text-(--text-muted) text-sm">
				Choose where {sandbox.name} belongs.
				{moves ? MOVED_NOTE : UNCHANGED_NOTE}
			</p>
			<form.AppField name="environmentId">
				{#snippet children()}
					<SandboxTargetField
						projectId={values.current.projectId}
						onProjectChange={(projectId) =>
							form.setFieldValue('projectId', projectId)}
					/>
				{/snippet}
			</form.AppField>
			{#if values.current.environmentId}
				<form.AppField name="joinEnvironmentNetwork">
					{#snippet children(field)}
						<field.SwitchField
							label={JOIN_NETWORK_LABEL}
							description={JOIN_NETWORK_DESCRIPTION}
						/>
					{/snippet}
				</form.AppField>
			{/if}
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<Chip
					type="submit"
					variant="primary"
					loading={change.isPending}
					disabled={pristine.current}
				>
					Save
				</Chip>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
