<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Volume } from '@snapflow/api-client';

export interface GrowVolumeNotice {
	title: string;
	description: string;
}

interface GrowVolumeModalProps {
	volume: Volume | null;
	title: string;
	description: string;
	submitLabel: string;
	notice?: GrowVolumeNotice | null;
	onGrow: (sizeGiB: number) => Promise<unknown>;
}
</script>

<script lang="ts">
import { VOLUME_SIZE_LIMITS } from '@snapflow/schemas/volume/constants/volume.constants';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import { gibibytes } from '#lib/components/form/unit-adornments.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import {
	growVolumeFormSchema,
	growVolumeHint,
} from '#lib/features/volumes/lib/volume-size.ts';

let {
	volume,
	title,
	description,
	submitLabel,
	notice = null,
	onGrow,
}: GrowVolumeModalProps = $props();

const modal = useModal();
const form = createAppForm(() => ({
	defaultValues: {
		sizeGiB: String(
			volume?.targetSizeGiB ?? volume?.sizeGiB ?? VOLUME_SIZE_LIMITS.DEFAULT_GIB
		),
	},
	validationLogic: revalidateLogic(),
	validators: { onDynamic: growVolumeFormSchema(volume) },
	onSubmit: async ({ value }) => {
		const grown = await submitMutation(() => onGrow(Number(value.sizeGiB)));
		if (grown) modal.settle();
	},
}));
const isSubmitting = form.useSelector((state) => state.isSubmitting);
const pristine = form.useSelector((state) => state.isDefaultValue);

modal.guard({
	pending: () => isSubmitting.current,
	dirty: () => !pristine.current,
});
</script>

<ModalHeader>{title}</ModalHeader>
<form class="contents" novalidate onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<p class="text-pretty text-(--text-muted) text-sm">{description}</p>
			<form.AppField name="sizeGiB">
				{#snippet children(field)}
					<field.TextField
						label="Size"
						width="short"
						inputmode="numeric"
						autocomplete="off"
						endAdornment={gibibytes}
						hint={growVolumeHint(volume)}
					/>
				{/snippet}
			</form.AppField>
			{#if notice}
				<Notice
					tone="warning"
					announce={false}
					title={notice.title}
					description={notice.description}
				/>
			{/if}
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton>{submitLabel}</form.SubmitButton>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
