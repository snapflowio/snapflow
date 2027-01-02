<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { GitProvider } from '@snapflow/api-client';
import type { ModalResult } from '#lib/components/ui/modal/modal-entry.svelte.ts';

interface GitProviderModalProps extends ModalResult<GitProvider> {
	provider: GitProvider | null;
}

const SAVED_SECRET_HINT =
	'Leave empty to keep the saved one. A new secret disconnects the provider until you connect it again.';
const GITHUB_DESCRIPTION =
	'GitHub opens next. Create the app there, then choose the repositories Snapflow may read.';
const CHOICE_TITLE = 'Add git provider';
const UPDATE_TITLE = 'Update git provider';
const GITHUB_CHOICE_META =
	'Create a GitHub App for your account or organization';
const OAUTH_CHOICE_META = 'Connect with an OAuth application';

const ProviderStep = {
	Choice: 'choice',
	Details: 'details',
} as const;

type ProviderStep = (typeof ProviderStep)[keyof typeof ProviderStep];
</script>

<script lang="ts">
import { GitProviderType } from '@snapflow/api-client';
import { DEFAULT_GIT_PROVIDER_URL } from '@snapflow/schemas/git-provider/constants/git-provider.constants';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import { untrack } from 'svelte';
import {
	createGithubAppMutationOptions,
	createGitProviderMutationOptions,
	updateGitProviderMutationOptions,
} from '#lib/api/git-providers.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FieldGrid from '#lib/components/form/field-grid.svelte';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalChoice from '#lib/components/ui/modal/modal-choice.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { ModalSteps } from '#lib/components/ui/modal/modal-steps.svelte.ts';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import {
	createGitProviderBody,
	type GitProviderFormValues,
	githubAppBody,
	gitProviderFormSchema,
	gitProviderFormValues,
	isOauthValues,
	updateGitProviderBody,
} from '#lib/features/git-providers/lib/git-provider-form.ts';
import {
	GIT_PROVIDER_LABEL,
	GIT_PROVIDER_TYPE_OPTIONS,
	isOauthProvider,
	OAUTH_PROVIDER_SPECS,
} from '#lib/features/git-providers/lib/git-provider-types.ts';
import { registerGithubApp } from '#lib/features/git-providers/lib/register-github-app.ts';
import OauthSetup from './oauth-setup.svelte';

let { provider }: GitProviderModalProps = $props();

const modal = useModal<GitProvider>();
const steps = new ModalSteps<ProviderStep>(
	untrack(() => provider) ? ProviderStep.Details : ProviderStep.Choice
);

const registerApp = createMutation(() => createGithubAppMutationOptions());
const create = createMutation(() => createGitProviderMutationOptions());
const update = createMutation(() => updateGitProviderMutationOptions());

async function save(values: GitProviderFormValues): Promise<void> {
	if (provider) {
		const updated = await update.mutateAsync({
			path: { gitProviderId: provider.id },
			body: updateGitProviderBody(values),
		});
		modal.settle(updated);
	} else if (isOauthValues(values)) {
		const created = await create.mutateAsync({
			body: createGitProviderBody(values),
		});
		modal.settle(created);
	} else {
		registerGithubApp(
			await registerApp.mutateAsync({ body: githubAppBody(values) })
		);
	}
}

const form = createAppForm(() => ({
	defaultValues: gitProviderFormValues(provider),
	validationLogic: revalidateLogic(),
	validators: { onDynamic: gitProviderFormSchema(provider) },
	onSubmit: async ({ value }) => {
		await submitMutation(() => save(value));
	},
}));
const selectedType = form.useSelector((state) => state.values.type);
const type = $derived(selectedType.current);
const text = $derived.by(() => {
	if (provider) return { submit: 'Update provider' };
	return isOauthProvider(type)
		? { submit: 'Add and connect' }
		: { submit: 'Continue on GitHub', description: GITHUB_DESCRIPTION };
});
const isDefault = form.useSelector((state) => state.isDefaultValue);
const submitting = form.useSelector((state) => state.isSubmitting);
const chosen = $derived(steps.current === ProviderStep.Details);
const title = $derived.by(() => {
	if (provider) return UPDATE_TITLE;
	return chosen ? GIT_PROVIDER_LABEL[type] : CHOICE_TITLE;
});

function choose(value: GitProviderType): void {
	form.setFieldValue('type', value);
	form.setFieldValue('url', DEFAULT_GIT_PROVIDER_URL[value]);
	steps.go(ProviderStep.Details);
}

modal.guard({
	pending: () => submitting.current,
	dirty: () => chosen && !isDefault.current,
});

const submitForm = formSubmitHandler(form);

function submit(event: SubmitEvent & { currentTarget: HTMLFormElement }): void {
	if (!chosen) {
		event.preventDefault();
		return;
	}
	void submitForm(event);
}
</script>

{#snippet backAction()}
	<Chip variant="secondary" disabled={submitting.current} onclick={steps.back}
		>Back</Chip
	>
{/snippet}

<ModalHeader back={steps.canGoBack ? steps.back : undefined}>
	{title}
</ModalHeader>
<form class="contents" onsubmit={submit}>
	<form.AppForm>
		<ModalBody>
			<ModalViewport key={steps.current} direction={steps.direction}>
				{#if !chosen}
					<div class="flex flex-col gap-2">
						{#each GIT_PROVIDER_TYPE_OPTIONS as option (option.value)}
							<ModalChoice
								icon={option.icon}
								title={option.title}
								meta={isOauthProvider(option.value)
									? OAUTH_CHOICE_META
									: GITHUB_CHOICE_META}
								onSelect={() => choose(option.value)}
							/>
						{/each}
					</div>
				{:else}
					{#if text.description}
						<p class="text-pretty text-(--text-muted) text-sm">
							{text.description}
						</p>
					{/if}
					{#if !provider && isOauthProvider(type)}
						<OauthSetup {type} />
					{/if}
					<form.AppField name="name">
						{#snippet children(field)}
							<field.TextField
								label={provider || isOauthProvider(type)
									? 'Name'
									: 'Name (optional)'}
								placeholder={`Acme ${GIT_PROVIDER_LABEL[type]}`}
								autocomplete="off"
							/>
						{/snippet}
					</form.AppField>
					{#if !provider && type !== GitProviderType.Bitbucket}
						<form.AppField name="url">
							{#snippet children(field)}
								<field.TextField
									label="Server URL"
									monospace
									autocomplete="off"
									hint="Change it only for your own server, which must be reachable from the internet."
								/>
							{/snippet}
						</form.AppField>
					{/if}
					{#if isOauthProvider(type)}
						{@const spec = OAUTH_PROVIDER_SPECS[type]}
						<FieldGrid>
							<form.AppField name="clientId">
								{#snippet children(field)}
									<field.TextField
										label={spec.clientIdLabel}
										monospace
										autocomplete="off"
									/>
								{/snippet}
							</form.AppField>
							<form.AppField name="clientSecret">
								{#snippet children(field)}
									<field.TextField
										label={spec.clientSecretLabel}
										secret
										monospace
										autocomplete="new-password"
										hint={provider ? SAVED_SECRET_HINT : undefined}
									/>
								{/snippet}
							</form.AppField>
						</FieldGrid>
						<form.AppField name="namespaces">
							{#snippet children(field)}
								<field.TextField
									label={spec.namespacesLabel}
									monospace
									autocomplete="off"
									placeholder={spec.namespacesPlaceholder}
									hint={spec.namespacesHint}
								/>
							{/snippet}
						</form.AppField>
					{:else if !provider}
						<form.AppField name="organization">
							{#snippet children(field)}
								<field.TextField
									label="GitHub organization (optional)"
									monospace
									autocomplete="off"
									placeholder="acme"
									hint="Leave it empty to create the app in your personal account."
								/>
							{/snippet}
						</form.AppField>
					{/if}
					<form.AppField name="sharedWithOrganization">
						{#snippet children(field)}
							<field.SwitchField
								label="Share with the organization"
								description="Every member can deploy from its repositories. Otherwise only you and the owners and admins see it."
							/>
						{/snippet}
					</form.AppField>
				{/if}
			</ModalViewport>
		</ModalBody>
		{#if !chosen}
			<ModalFooter />
		{:else}
			<ModalFooter secondary={steps.canGoBack ? backAction : undefined}>
				{#snippet primary()}
					<form.SubmitButton>{text.submit}</form.SubmitButton>
				{/snippet}
			</ModalFooter>
		{/if}
	</form.AppForm>
</form>
