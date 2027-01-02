<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { GIT_COMMIT_PATTERN } from '@snapflow/schemas/git-provider/constants/git-provider.constants';
import * as z from 'zod';
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

const deployCommitFormSchema = z.object({
	commit: z
		.string()
		.trim()
		.toLowerCase()
		.regex(GIT_COMMIT_PATTERN, 'Enter the full commit SHA, 40 characters'),
	title: z.string(),
});
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';

let { detail }: { detail: ServiceDetail } = $props();

const modal = useModal();

const form = createAppForm(() => ({
	defaultValues: { commit: '', title: '' },
	validationLogic: revalidateLogic(),
	validators: { onDynamic: deployCommitFormSchema },
	onSubmit: async ({ value }) => {
		const { commit, title } = deployCommitFormSchema.parse(value);
		await submitMutation(async () => {
			const deployment = await detail.deploy.mutateAsync({
				serviceId: detail.serviceId,
				commit,
				title: title.trim() || undefined,
			});
			modal.settle();
			detail.showDeployment(deployment);
		});
	},
}));
const isDefaultValue = form.useSelector((state) => state.isDefaultValue);
const isSubmitting = form.useSelector((state) => state.isSubmitting);
modal.guard({
	pending: () => isSubmitting.current,
	dirty: () => !isDefaultValue.current,
});
</script>

<ModalHeader>Deploy a commit</ModalHeader>
<form class="contents" onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<p class="text-pretty text-(--text-muted) text-sm">
				Deploys this commit once. The next deployment uses the latest commit of
				the branch again.
			</p>
			<form.AppField name="commit">
				{#snippet children(field)}
					<field.TextField
						label="Commit"
						monospace
						autocomplete="off"
						placeholder="4f9c0d1e2b3a…"
						hint="The full SHA of a commit in the repository of this service."
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="title">
				{#snippet children(field)}
					<field.TextField
						label="Title (optional)"
						autocomplete="off"
						placeholder="Manual deployment"
					/>
				{/snippet}
			</form.AppField>
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton>Deploy commit</form.SubmitButton>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
