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
import type { NamedRecoveryAction } from '#lib/features/sandboxes/lib/sandbox-recovery.ts';

interface SandboxNamedActionModalProps {
	sandbox: Sandbox;
	action: NamedRecoveryAction;
}

const PLACEHOLDER_SUFFIX = {
	fork: '-fork',
	snapshot: '-snapshot',
} as const satisfies Record<NamedRecoveryAction, string>;
</script>

<script lang="ts">
import { DISPLAY_NAME_MAX_LENGTH } from '@snapflow/schemas/common/constants/display-name.constants';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import { IdempotentSubmission } from '#lib/api/client/api-client.ts';
import {
	forkSandboxMutationOptions,
	sandboxSnapshotMutationOptions,
} from '#lib/api/sandboxes/sandbox-lifecycle.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { AUTO_DISMISS_MS } from '#lib/components/ui/toast/toast-model.ts';
import { toast } from '#lib/components/ui/toast/toasts.svelte.ts';
import {
	NAMED_ACTION_COPY,
	namedRecoverySchema,
} from '#lib/features/sandboxes/lib/sandbox-recovery.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';

let { sandbox, action }: SandboxNamedActionModalProps = $props();

const modal = useModal();
const forkSubmission = new IdempotentSubmission();
const snapshotSubmission = new IdempotentSubmission();
const fork = createMutation(() =>
	forkSandboxMutationOptions(sandbox.id, forkSubmission)
);
const snapshot = createMutation(() =>
	sandboxSnapshotMutationOptions(sandbox.id, snapshotSubmission)
);
const copy = $derived(NAMED_ACTION_COPY[action]);
const form = createAppForm(() => ({
	defaultValues: { action, name: '' },
	validationLogic: revalidateLogic(),
	validators: { onDynamic: namedRecoverySchema },
	onSubmit: async ({ value }) => {
		const name = value.name.trim();
		const succeeded = await submitMutation(() =>
			action === 'fork'
				? fork.mutateAsync({ name: name || undefined })
				: snapshot.mutateAsync({ name })
		);
		if (!succeeded) return;
		modal.settle();
		if (action === 'snapshot') announceSnapshot();
	},
}));
const isSubmitting = form.useSelector((state) => state.isSubmitting);
const pristine = form.useSelector((state) => state.isDefaultValue);

modal.guard({
	pending: () => isSubmitting.current,
	dirty: () => !pristine.current,
});

function announceSnapshot(): void {
	toast.success('Snapshot creation started', {
		action: { label: 'View snapshots', to: resolvePath(Path.SNAPSHOTS) },
		duration: AUTO_DISMISS_MS,
	});
}
</script>

<ModalHeader>{copy.title}</ModalHeader>
<form class="contents" novalidate onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<form.AppField name="name">
				{#snippet children(field)}
					<field.TextField
						label={action === 'fork' ? 'Name (optional)' : 'Name'}
						maxlength={DISPLAY_NAME_MAX_LENGTH}
						placeholder={`${sandbox.name}${PLACEHOLDER_SUFFIX[action]}`}
					/>
				{/snippet}
			</form.AppField>
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton>{copy.label}</form.SubmitButton>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
