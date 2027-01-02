<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { displayName } from '@snapflow/schemas/common/fields/string.field';
import * as z from 'zod';
import {
	AUTOMATIC_BACKUP_DESCRIPTION,
	AUTOMATIC_BACKUP_LABEL,
} from '#lib/features/volumes/lib/volume-backup.ts';
import { newVolumeSizeText } from '#lib/features/volumes/lib/volume-size.ts';

const createVolumeSchema = z.object({
	name: displayName.min(1, 'Name is required'),
	sizeGiB: newVolumeSizeText,
	backupEnabled: z.boolean(),
});
</script>

<script lang="ts">
import { DISPLAY_NAME_MAX_LENGTH } from '@snapflow/schemas/common/constants/display-name.constants';
import { VOLUME_SIZE_LIMITS } from '@snapflow/schemas/volume/constants/volume.constants';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import { IdempotentSubmission } from '#lib/api/client/api-client.ts';
import { createVolumeMutationOptions } from '#lib/api/volumes.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';

const modal = useModal();
const createVolume = createMutation(() => createVolumeMutationOptions());
const volumeCreation = new IdempotentSubmission();
const form = createAppForm(() => ({
	defaultValues: {
		name: '',
		sizeGiB: String(VOLUME_SIZE_LIMITS.DEFAULT_GIB),
		backupEnabled: true,
	},
	validationLogic: revalidateLogic(),
	validators: { onDynamic: createVolumeSchema },
	onSubmit: async ({ value }) => {
		const body = {
			name: value.name.trim(),
			sizeGiB: Number(value.sizeGiB),
			backupEnabled: value.backupEnabled,
		};
		const created = await submitMutation(() =>
			volumeCreation.send(body, (headers) =>
				createVolume.mutateAsync({ body, headers })
			)
		);
		if (created) modal.settle();
	},
}));
const isSubmitting = form.useSelector((state) => state.isSubmitting);
const pristine = form.useSelector((state) => state.isDefaultValue);

modal.guard({
	pending: () => isSubmitting.current,
	dirty: () => !pristine.current,
});
</script>

<ModalHeader>New volume</ModalHeader>
<form class="contents" novalidate onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<form.AppField name="name">
				{#snippet children(field)}
					<field.TextField
						label="Name"
						placeholder="workspace-data"
						autocomplete="off"
						maxlength={DISPLAY_NAME_MAX_LENGTH}
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="sizeGiB">
				{#snippet children(field)}
					<field.TextField
						label="Size (GiB)"
						type="number"
						min={VOLUME_SIZE_LIMITS.MINIMUM_GIB}
						max={VOLUME_SIZE_LIMITS.MAXIMUM_CREATED_GIB}
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="backupEnabled">
				{#snippet children(field)}
					<field.SwitchField
						label={AUTOMATIC_BACKUP_LABEL}
						description={AUTOMATIC_BACKUP_DESCRIPTION}
					/>
				{/snippet}
			</form.AppField>
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton>Create volume</form.SubmitButton>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
