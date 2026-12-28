<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const PASSWORD_SAVED_HINT =
	'A password is saved. Enter it again when you change this card.';
</script>

<script lang="ts">
import { registryForImage } from '@snapflow/schemas/registry/utils/registry-match.util';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { saveDockerSourceMutationOptions } from '#lib/api/applications.ts';
import { registriesQueryOptions } from '#lib/api/registries.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FormCard from '#lib/components/form/form-card.svelte';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import { dockerSourceFormSchema } from '#lib/features/applications/lib/application-forms.ts';
import type { SourceCardProps } from '#lib/features/applications/lib/application-source.ts';
import {
	imageOnRegistry,
	RegistryAccess,
	registryAccess,
	savedRegistryAddress,
	usableRegistries,
} from '#lib/features/applications/lib/image-registry.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';

let { application, canWrite, active, picker, note }: SourceCardProps = $props();

const permission = getOrganizationPermission();
const registriesQuery = createQuery(() => ({
	...registriesQueryOptions(),
	enabled: permission.can({ registries: ['read'] }),
}));
const registries = $derived(usableRegistries(registriesQuery.data ?? []));
const accessOptions = $derived([
	{ value: RegistryAccess.Public, label: 'Public image' },
	...registries.map((registry) => ({
		value: registry.id,
		label: `${registry.registryName} (${savedRegistryAddress(registry)})`,
	})),
	{ value: RegistryAccess.Custom, label: 'Other credentials' },
]);

const save = createMutation(() =>
	saveDockerSourceMutationOptions(application.id)
);

const form = createAppForm(() => ({
	defaultValues: {
		access: registryAccess(
			application.dockerImage,
			application.registryUsername,
			registries
		),
		dockerImage: application.dockerImage ?? '',
		registryUrl: application.registryUrl ?? '',
		username: application.registryUsername ?? '',
		password: '',
	},
	validationLogic: revalidateLogic(),
	validators: { onDynamic: dockerSourceFormSchema(registries) },
	onSubmit: async ({ value, formApi }) => {
		const custom = value.access === RegistryAccess.Custom;
		const saved = await submitMutation(() =>
			save.mutateAsync({
				dockerImage: value.dockerImage.trim(),
				registryUrl: (custom && value.registryUrl.trim()) || null,
				username: custom ? value.username.trim() : null,
				password: custom ? value.password : null,
			})
		);
		if (saved) formApi.reset({ ...value, password: '' });
	},
}));

function accessHint(access: string, image: string): string | undefined {
	if (access === RegistryAccess.Custom) {
		return 'Saved with this service only.';
	}
	if (access !== RegistryAccess.Public) {
		return 'Snapflow signs in with the credentials saved for your team.';
	}
	const registry = registryForImage(registries, image);
	return registry
		? `Snapflow signs in with ${registry.registryName}, your saved registry for ${savedRegistryAddress(registry)}.`
		: 'Pulled without signing in.';
}

function chooseAccess(access: string): void {
	const registry = registries.find(({ id }) => id === access);
	if (!registry) return;
	form.setFieldValue('dockerImage', (image) =>
		imageOnRegistry(image, registry)
	);
}
</script>

<form.AppForm>
	<FormCard
		title="Source"
		description="Where the code or image of this service comes from."
		tabs={picker}
		footerNote={note}
		canSave={canWrite}
		saveUnchanged={!active}
		onsubmit={formSubmitHandler(form)}
	>
		<SettingsRows>
			<form.Subscribe selector={(state) => state.values.dockerImage}>
				{#snippet children(image)}
					<form.AppField
						name="access"
						listeners={{ onChange: ({ value }) => chooseAccess(value) }}
					>
						{#snippet children(field)}
							<field.SelectField
								label="Registry"
								options={accessOptions}
								hint={accessHint(field.state.value, image)}
							/>
						{/snippet}
					</form.AppField>
				{/snippet}
			</form.Subscribe>
			<form.AppField name="dockerImage">
				{#snippet children(field)}
					<field.TextField
						label="Image"
						autocomplete="off"
						placeholder="E.g. registry.example.com/app:latest"
						hint="Include the registry unless it's a Docker Hub image."
					/>
				{/snippet}
			</form.AppField>
		</SettingsRows>
		<form.Subscribe selector={(state) => state.values.access}>
			{#snippet children(access)}
				{#if access === RegistryAccess.Custom}
					<SettingsRows title="Credentials">
						<form.AppField name="registryUrl">
							{#snippet children(field)}
								<field.TextField
									label="Registry URL (optional)"
									autocomplete="off"
									placeholder="registry.example.com"
									hint="Only used to log in. It isn't added to the image URL."
								/>
							{/snippet}
						</form.AppField>
						<form.AppField name="username">
							{#snippet children(field)}
								<field.TextField
									label="Username"
									autocomplete="off"
									placeholder="username"
								/>
							{/snippet}
						</form.AppField>
						<form.AppField name="password">
							{#snippet children(field)}
								<field.TextField
									label="Password"
									secret
									autocomplete="new-password"
									placeholder="Password or access token"
									hint={application.hasRegistryPassword
										? PASSWORD_SAVED_HINT
										: undefined}
								/>
							{/snippet}
						</form.AppField>
					</SettingsRows>
				{/if}
			{/snippet}
		</form.Subscribe>
	</FormCard>
</form.AppForm>
