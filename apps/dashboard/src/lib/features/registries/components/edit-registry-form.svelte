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
	DockerRegistry,
	UpdateDockerRegistry,
} from '@snapflow/api-client';
import { registryOrigin } from '@snapflow/schemas/docker-registry/utils/registry-url.util';
import * as z from 'zod';
import { registryUrlSchema } from '#lib/features/registries/lib/registry-validation.ts';

const PASSWORD_REQUIRED_MESSAGE =
	'Enter the registry password again when you change its URL.';

const fieldsSchema = z.object({
	name: z.string().min(1, 'Name is required'),
	url: registryUrlSchema,
	username: z.string().min(1, 'Username is required'),
	password: z.string(),
	project: z.string(),
});

function editRegistrySchema(currentUrl: string) {
	const currentOrigin = registryOrigin(currentUrl);
	return fieldsSchema.superRefine((value, context) => {
		if (value.password.trim() !== '') return;
		if (registryOrigin(value.url) === currentOrigin) return;
		context.addIssue({
			code: 'custom',
			path: ['password'],
			message: PASSWORD_REQUIRED_MESSAGE,
		});
	});
}

type EditRegistryValues = z.infer<typeof fieldsSchema>;
type EditableRegistry = Pick<
	DockerRegistry,
	'name' | 'project' | 'url' | 'username'
>;

const TEXT_FIELDS = [
	['name', 'Name', 'production-registry'],
	['url', 'URL', 'docker.io'],
	['username', 'Username', 'myusername'],
] as const;

function registryValues(registry: EditableRegistry | null): EditRegistryValues {
	return {
		name: registry?.name ?? '',
		url: registry?.url ?? '',
		username: registry?.username ?? '',
		password: '',
		project: registry?.project || '',
	};
}

export interface EditRegistryFormProps {
	registry: EditableRegistry | null;
	onCancel: () => void;
	onEditRegistry: (data: UpdateDockerRegistry) => Promise<void>;
	loading?: boolean;
}
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import { formSubmitHandler } from '#lib/components/form/submit.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipModalBody from '#lib/components/ui/chip-modal/chip-modal-body.svelte';
import ChipModalFooter from '#lib/components/ui/chip-modal/chip-modal-footer.svelte';
import ChipModalHeader from '#lib/components/ui/chip-modal/chip-modal-header.svelte';

let {
	registry,
	onCancel,
	onEditRegistry,
	loading = false,
}: EditRegistryFormProps = $props();

const form = createAppForm(() => ({
	defaultValues: registryValues(registry),
	validationLogic: revalidateLogic(),
	validators: { onDynamic: editRegistrySchema(registry?.url ?? '') },
	onSubmit: async ({ value }) => {
		await onEditRegistry({
			name: value.name.trim(),
			url: value.url.trim(),
			username: value.username.trim(),
			password: value.password.trim() || undefined,
			project: value.project.trim() || undefined,
		});
	},
}));
</script>

<form class="contents" novalidate onsubmit={formSubmitHandler(form)}>
	<ChipModalHeader onClose={onCancel} closeDisabled={loading}>
		Edit registry
	</ChipModalHeader>
	<ChipModalBody>
		{#each TEXT_FIELDS as [name, label, placeholder] (name)}
			<form.AppField {name}>
				{#snippet children(field)}
					<field.TextField {label} {placeholder} autocomplete="off" />
				{/snippet}
			</form.AppField>
		{/each}
		<form.AppField name="password">
			{#snippet children(field)}
				<field.TextField
					label="Password"
					secret
					placeholder="Leave blank to keep it while the URL stays the same"
				/>
			{/snippet}
		</form.AppField>
		<form.AppField name="project">
			{#snippet children(field)}
				<field.TextField
					label="Project"
					placeholder="my-project"
					autocomplete="off"
				/>
			{/snippet}
		</form.AppField>
	</ChipModalBody>
	<ChipModalFooter {onCancel} cancelDisabled={loading}>
		{#snippet primaryAction()}
			<Chip {loading} type="submit" variant="primary" disabled={loading}>
				Save
			</Chip>
		{/snippet}
	</ChipModalFooter>
</form>
