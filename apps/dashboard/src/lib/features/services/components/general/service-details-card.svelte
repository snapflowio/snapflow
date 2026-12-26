<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { DatabaseEngine, Service, Tag } from '@snapflow/api-client';
import * as z from 'zod';

export interface ServiceDetailsChange {
	name: string;
	description: string | null;
	icon: string | null;
}

interface ServiceDetailsCardProps {
	service: Service & { tags: readonly Tag[] };
	databaseEngine?: DatabaseEngine;
	canWrite: boolean;
	onSave: (change: ServiceDetailsChange) => Promise<unknown>;
}

const serviceDetailsSchema = z.object({
	name: z.string().trim().min(1, 'Name is required'),
	description: z.string(),
	icon: z.string().nullable(),
	tagIds: z.array(z.string()),
});
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { replaceServiceTagsMutationOptions } from '#lib/api/services/services.ts';
import { tagsQueryOptions } from '#lib/api/tags.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FormCard from '#lib/components/form/form-card.svelte';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import SettingsCopyRow from '#lib/components/settings/settings-copy-row.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import ServiceIconField from '#lib/features/services/components/general/service-icon-field.svelte';
import { APP_NAME_INFO } from '#lib/features/services/lib/service-details.ts';
import { serviceTile } from '#lib/features/services/lib/service-kind.ts';
import { Path } from '#lib/routing/paths.ts';
import { resolve } from '$app/paths';

let { service, databaseEngine, canWrite, onSave }: ServiceDetailsCardProps =
	$props();

const tagsQuery = createQuery(() => tagsQueryOptions());
const replaceTags = createMutation(() => replaceServiceTagsMutationOptions());
const savedTagIds = $derived(service.tags.map(({ id }) => id));
const tagOptions = $derived(
	(tagsQuery.data ?? service.tags).map(({ id, name }) => ({
		value: id,
		label: name,
	}))
);

async function save({
	tagIds,
	...details
}: z.output<typeof serviceDetailsSchema>): Promise<void> {
	const tagsChanged =
		new Set(savedTagIds).symmetricDifference(new Set(tagIds)).size > 0;
	await onSave({
		name: details.name.trim(),
		description: details.description.trim() || null,
		icon: details.icon,
	});
	if (tagsChanged) {
		await replaceTags.mutateAsync({ serviceId: service.id, tagIds });
	}
}

const form = createAppForm(() => ({
	defaultValues: {
		name: service.name,
		description: service.description ?? '',
		icon: service.icon,
		tagIds: savedTagIds,
	},
	validationLogic: revalidateLogic(),
	validators: { onDynamic: serviceDetailsSchema },
	onSubmit: async ({ value, formApi }) => {
		const saved = await submitMutation(() => save(value));
		if (saved) formApi.reset(value);
	},
}));
</script>

{#snippet tagHint()}
	Filter services by tag in the environment.
	<a
		href={resolve(Path.SETTINGS_TAGS)}
		class="rounded-sm text-link outline-none focus-visible:focus-ring"
	>
		Manage tags
	</a>
{/snippet}

<form.AppForm>
	<FormCard
		title="Service details"
		description="How your team finds and recognizes this service."
		canSave={canWrite}
		onsubmit={formSubmitHandler(form)}
	>
		<SettingsRows>
			<form.AppField name="icon">
				{#snippet children()}
					<ServiceIconField
						fallback={serviceTile({
							kind: service.kind,
							databaseEngine,
							icon: null,
						})}
						disabled={!canWrite}
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="name">
				{#snippet children(field)}
					<field.TextField
						label="Name"
						placeholder="Frontend"
						autocomplete="off"
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="description">
				{#snippet children(field)}
					<field.TextField
						label="Description (optional)"
						placeholder="Description of your service..."
						autocomplete="off"
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="tagIds">
				{#snippet children(field)}
					<field.MultiSelectField
						label="Tags"
						options={tagOptions}
						placeholder="Select tags..."
						emptyLabel="No tags"
						hint={tagHint}
						searchable
					/>
				{/snippet}
			</form.AppField>
		</SettingsRows>
		<SettingsRows title="Identifiers">
			<SettingsCopyRow
				label="App name"
				info={APP_NAME_INFO}
				value={service.appName}
				copyLabel="Copy app name"
			/>
			<SettingsCopyRow
				label="Service ID"
				value={service.id}
				copyLabel="Copy service ID"
			/>
			<SettingsRow label="Created">
				<Timestamp value={service.createdAt} />
			</SettingsRow>
		</SettingsRows>
	</FormCard>
</form.AppForm>
