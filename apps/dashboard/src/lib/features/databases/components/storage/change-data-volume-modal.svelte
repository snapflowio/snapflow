<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Database, Deployment, Volume } from '@snapflow/api-client';
import type { ModalResult } from '#lib/components/ui/modal/modal-entry.svelte.ts';

interface ChangeDataVolumeModalProps extends ModalResult<Deployment> {
	database: Database;
	volumes: readonly Volume[];
}

const CREDENTIALS_RULE =
	'The data keeps the users and passwords it was saved with. They must match the credentials of this database.';
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import { changeDatabaseVolumeMutationOptions } from '#lib/api/databases.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import { formSubmitHandler } from '#lib/components/form/submit.ts';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import {
	changeVolumeFormSchema,
	dataVolumeOption,
} from '#lib/features/databases/lib/data-volume.ts';
import { ENGINE_GUIDE } from '#lib/features/databases/lib/engine-guide.ts';

let { database, volumes }: ChangeDataVolumeModalProps = $props();

const modal = useModal<Deployment>();
const change = createMutation(() =>
	changeDatabaseVolumeMutationOptions(database.id)
);
const options = $derived(volumes.map(dataVolumeOption));

const form = createAppForm(() => ({
	defaultValues: { volumeId: '' },
	validationLogic: revalidateLogic(),
	validators: { onDynamic: changeVolumeFormSchema },
	onSubmit: async ({ value }) => {
		const deployment = await change.mutateAsync(value).catch(() => null);
		if (deployment) modal.settle(deployment);
	},
}));
const volumeId = form.useSelector((state) => state.values.volumeId);
const pristine = form.useSelector((state) => state.isDefaultValue);
const submitting = form.useSelector((state) => state.isSubmitting);
const lastImage = $derived(
	volumes.find(({ id }) => id === volumeId.current)?.databaseData?.image
);

modal.guard({
	pending: () => submitting.current,
	dirty: () => !pristine.current,
});
</script>

<ModalHeader>Use existing data</ModalHeader>
<form class="contents" onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<p class="text-pretty text-(--text-muted) text-sm">
				{database.dataVolumeId
					? `${database.name} restarts on the volume you choose. The current one stays on the Volumes page and stays billed.`
					: `${database.name} starts on the volume you choose.`}
			</p>
			<form.AppField name="volumeId">
				{#snippet children(field)}
					<field.SelectField
						label="Volume"
						placeholder="Choose a volume"
						searchable
						searchPlaceholder="Search volumes"
						{options}
					/>
				{/snippet}
			</form.AppField>
			{#if lastImage && lastImage !== database.image}
				<Notice
					tone="warning"
					title={`${lastImage} last ran on this data, and this database runs ${database.image}.`}
					description={ENGINE_GUIDE[database.engine].versionRule}
				/>
			{/if}
			<p class="text-(--text-subtle) text-xs">{CREDENTIALS_RULE}</p>
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton>
					{database.dataVolumeId ? 'Change and restart' : 'Use and start'}
				</form.SubmitButton>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
