<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { RegistryProvider } from '#lib/features/registries/lib/registry-provider-specs.ts';
import type { RegistryForm } from '#lib/features/registries/state/registry-form.svelte.ts';

interface RegistryFieldsProps {
	form: RegistryForm;
	provider: RegistryProvider;
	saved?: boolean;
}

const GCP_KEY_PLACEHOLDER = '{\n  "type": "service_account"\n}';
const GCP_KEY_ROWS = 8;
const KEEP_PASSWORD_HINT =
	'Leave it blank to keep the saved one while the URL stays the same.';
const ROLE_HINT =
	'Snapflow assumes this role to pull images. No password is stored.';
const SAVED_IMAGE_PREFIX_LABEL = 'Image prefix';
</script>

<script lang="ts">
import {
	REGISTRY_PROVIDER_SPECS,
	registryUrlPlaceholder,
	registryUsernamePlaceholder,
} from '#lib/features/registries/lib/registry-provider-specs.ts';

let { form, provider, saved = false }: RegistryFieldsProps = $props();

const spec = $derived(REGISTRY_PROVIDER_SPECS[provider]);
const passwordHint = $derived(saved ? KEEP_PASSWORD_HINT : undefined);
const imagePrefixLabel = $derived(
	spec.imagePrefixLabel ?? (saved ? SAVED_IMAGE_PREFIX_LABEL : null)
);
</script>

<form.AppField name="registryName">
	{#snippet children(field)}
		<field.TextField
			label="Name"
			placeholder="production-registry"
			autocomplete="off"
		/>
	{/snippet}
</form.AppField>
{#if !spec.urlHidden}
	<form.AppField name="registryUrl">
		{#snippet children(field)}
			<field.TextField
				label="URL"
				placeholder={registryUrlPlaceholder(provider)}
				autocomplete="off"
			/>
		{/snippet}
	</form.AppField>
{/if}
{#if !spec.usernameHidden}
	<form.AppField name="username">
		{#snippet children(field)}
			<field.TextField
				label={spec.usernameLabel}
				placeholder={registryUsernamePlaceholder(provider)}
				autocomplete="off"
				hint={spec.passwordHidden ? ROLE_HINT : undefined}
			/>
		{/snippet}
	</form.AppField>
{/if}
{#if spec.passwordMultiline}
	<form.AppField name="password">
		{#snippet children(field)}
			<field.TextareaField
				label={spec.passwordLabel}
				placeholder={GCP_KEY_PLACEHOLDER}
				rows={GCP_KEY_ROWS}
				hint={passwordHint}
				class="font-mono text-xs"
			/>
		{/snippet}
	</form.AppField>
{:else if !spec.passwordHidden}
	<form.AppField name="password">
		{#snippet children(field)}
			<field.TextField label={spec.passwordLabel} secret hint={passwordHint} />
		{/snippet}
	</form.AppField>
{/if}
{#if imagePrefixLabel}
	<form.AppField name="imagePrefix">
		{#snippet children(field)}
			<field.TextField
				label={`${imagePrefixLabel} (optional)`}
				placeholder="my-team"
				autocomplete="off"
			/>
		{/snippet}
	</form.AppField>
{/if}
