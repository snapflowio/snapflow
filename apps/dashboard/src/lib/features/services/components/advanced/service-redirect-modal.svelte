<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ServiceRedirect } from '@snapflow/api-client';
import { REDIRECT_PRESETS } from '@snapflow/schemas/service/constants/service-redirect.constants';
import { RedirectPreset } from '@snapflow/schemas/service/enums/redirect-preset.enum';

interface ServiceRedirectModalProps {
	serviceId: string;
	redirect: ServiceRedirect | null;
}

const PRESETS = Object.values(RedirectPreset).map((id) => ({
	id,
	...REDIRECT_PRESETS[id],
}));
const [EXAMPLE_PRESET] = PRESETS;
</script>

<script lang="ts">
import { SERVICE_REDIRECT_DEFAULTS } from '@snapflow/schemas/service/constants/service-redirect.constants';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import {
	createServiceRedirectMutationOptions,
	updateServiceRedirectMutationOptions,
} from '#lib/api/services/networking.ts';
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
import { serviceRedirectFormSchema } from '#lib/features/services/lib/forms/advanced-forms.ts';

let { serviceId, redirect }: ServiceRedirectModalProps = $props();

const modal = useModal();
const presetsId = $props.id();

const create = createMutation(() =>
	createServiceRedirectMutationOptions(serviceId)
);
const update = createMutation(() => updateServiceRedirectMutationOptions());

const form = createAppForm(() => ({
	defaultValues: {
		regex: redirect?.regex ?? '',
		replacement: redirect?.replacement ?? '',
		permanent: redirect?.permanent ?? SERVICE_REDIRECT_DEFAULTS.PERMANENT,
	},
	validationLogic: revalidateLogic(),
	validators: { onDynamic: serviceRedirectFormSchema },
	onSubmit: async ({ value }) => {
		const body = {
			regex: value.regex.trim(),
			replacement: value.replacement.trim(),
			permanent: value.permanent,
		};
		const saved = await submitMutation(() =>
			redirect
				? update.mutateAsync({ redirect, body })
				: create.mutateAsync(body)
		);
		if (saved) modal.settle();
	},
}));

const isDefaultValue = form.useSelector((state) => state.isDefaultValue);
const isSubmitting = form.useSelector((state) => state.isSubmitting);
modal.guard({
	pending: () => isSubmitting.current,
	dirty: () => !isDefaultValue.current,
});

function applyPreset(preset: (typeof PRESETS)[number]): void {
	form.setFieldValue('regex', preset.regex);
	form.setFieldValue('replacement', preset.replacement);
	form.setFieldValue('permanent', preset.permanent);
}
</script>

<ModalHeader>{redirect ? 'Update redirect' : 'Add redirect'}</ModalHeader>
<form class="contents" onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<p class="text-pretty text-(--text-muted) text-sm">
				Requests that match the pattern go to another URL.
			</p>
			<fieldset aria-labelledby={presetsId} class="flex min-w-0 flex-col gap-2">
				<span id={presetsId} class="font-medium text-(--text-primary) text-sm">
					Presets
				</span>
				<div class="flex flex-wrap gap-2">
					{#each PRESETS as preset (preset.id)}
						<Chip
							variant="outline"
							size="compact"
							onclick={() => applyPreset(preset)}
						>
							{preset.label}
						</Chip>
					{/each}
				</div>
			</fieldset>
			<form.AppField name="regex">
				{#snippet children(field)}
					<field.TextField
						label="Regex"
						monospace
						placeholder={EXAMPLE_PRESET?.regex}
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="replacement">
				{#snippet children(field)}
					<field.TextField
						label="Replacement"
						monospace
						placeholder={EXAMPLE_PRESET?.replacement}
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="permanent">
				{#snippet children(field)}
					<field.SwitchField
						label="Permanent"
						description="Browsers remember a permanent redirect and skip the original URL."
					/>
				{/snippet}
			</form.AppField>
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton
					>{redirect ? 'Update redirect' : 'Add redirect'}</form.SubmitButton
				>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
