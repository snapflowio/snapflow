<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Tag } from '@snapflow/api-client';

const TAG_NAME_PREVIEW = 'Tag name';

interface TagModalProps {
	tag: Tag | null;
}
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import {
	createTagMutationOptions,
	updateTagMutationOptions,
} from '#lib/api/tags.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import TagBadge from '#lib/features/tags/components/tag-badge.svelte';
import {
	DEFAULT_TAG_COLOR,
	tagFormSchema,
} from '#lib/features/tags/lib/tag-form.ts';

let { tag }: TagModalProps = $props();

const modal = useModal();
const createTag = createMutation(() => createTagMutationOptions());
const updateTag = createMutation(() => updateTagMutationOptions());
const title = $derived(tag ? 'Update tag' : 'Create tag');

const form = createAppForm(() => ({
	defaultValues: {
		name: tag?.name ?? '',
		color: tag?.color ?? DEFAULT_TAG_COLOR,
	},
	validationLogic: revalidateLogic(),
	validators: { onDynamic: tagFormSchema },
	onSubmit: async ({ value }) => {
		const body = { name: value.name.trim(), color: value.color };
		const saved = await submitMutation(() =>
			tag
				? updateTag.mutateAsync({ path: { tagId: tag.id }, body })
				: createTag.mutateAsync({ body })
		);
		if (saved) modal.settle();
	},
}));

const values = form.useSelector((state) => state.values);
const isDefault = form.useSelector((state) => state.isDefaultValue);
const submitting = form.useSelector((state) => state.isSubmitting);

modal.guard({
	pending: () => submitting.current,
	dirty: () => !isDefault.current,
});
</script>

<ModalHeader>{title}</ModalHeader>
<form class="contents" onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<form.AppField name="name">
				{#snippet children(field)}
					<field.TextField
						label="Name"
						placeholder="Production"
						autocomplete="off"
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="color">
				{#snippet children(field)}
					{#snippet swatch()}
						<input
							type="color"
							aria-label="Pick a color"
							value={field.state.value}
							oninput={(event) => field.handleChange(event.currentTarget.value)}
							class="size-6 shrink-0 cursor-pointer rounded-md border-0 bg-transparent p-0"
						>
					{/snippet}
					<field.TextField
						label="Color"
						placeholder={DEFAULT_TAG_COLOR}
						monospace
						startAdornment={swatch}
					/>
				{/snippet}
			</form.AppField>
			<div class="flex items-center gap-2 text-(--text-muted) text-sm">
				<span>Preview:</span>
				<TagBadge
					name={values.current.name || TAG_NAME_PREVIEW}
					color={values.current.color}
				/>
			</div>
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton
					>{tag ? 'Update tag' : 'Create tag'}</form.SubmitButton
				>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
