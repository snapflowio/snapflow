<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { TestRegistry } from '@snapflow/api-client';
import { DOCKER_HUB_URL } from '@snapflow/schemas/registry/constants/docker-hub.constants';
import Docker from '#lib/components/icons/docker.svelte';
import Github from '#lib/components/icons/github.svelte';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import type { RegistryValues } from '#lib/features/registries/lib/registry-form.ts';
import type { RegistryProvider } from '#lib/features/registries/lib/registry-provider-specs.ts';
import Cloud from '~icons/keyline-icons/cloud-two-tone';
import Container from '~icons/keyline-icons/container-two-tone';
import Server from '~icons/keyline-icons/server-two-tone';

const TITLE = 'Add registry';

const RegistryStep = {
	Provider: 'provider',
	Login: 'login',
} as const;

type RegistryStep = (typeof RegistryStep)[keyof typeof RegistryStep];

const PROVIDER_CHOICES = {
	generic: { icon: Server, meta: 'Any registry with a username and password' },
	dockerhub: { icon: Docker, meta: 'Sign in with a personal access token' },
	ghcr: { icon: Github, meta: 'Sign in with a personal access token' },
	gcp: { icon: Cloud, meta: 'Sign in with a service account key' },
	ecr: { icon: Container, meta: 'Pull through an IAM role, no password' },
} as const satisfies Record<
	RegistryProvider,
	{ icon: IconComponent; meta: string }
>;

const CLOUD_REGISTRY_TYPE: TestRegistry['registryType'] = 'cloud';

function registryBody({
	registryUrl,
	username,
	password,
	imagePrefix,
}: RegistryValues): TestRegistry {
	return {
		registryUrl: registryUrl || DOCKER_HUB_URL,
		username,
		password,
		imagePrefix: imagePrefix || null,
		registryType: CLOUD_REGISTRY_TYPE,
	};
}
</script>

<script lang="ts">
import { createMutation } from '@tanstack/svelte-query';
import { IdempotentSubmission } from '#lib/api/client/api-client.ts';
import {
	createRegistryMutationOptions,
	testRegistryMutationOptions,
} from '#lib/api/registries.ts';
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
	newRegistrySchema,
	newRegistryValues,
} from '#lib/features/registries/lib/registry-form.ts';
import {
	DEFAULT_REGISTRY_PROVIDER,
	REGISTRY_PROVIDER_OPTIONS,
	REGISTRY_PROVIDER_SPECS,
} from '#lib/features/registries/lib/registry-provider-specs.ts';
import { createRegistryForm } from '#lib/features/registries/state/registry-form.svelte.ts';
import RegistryFields from './registry-fields.svelte';

const modal = useModal();
const steps = new ModalSteps<RegistryStep>(RegistryStep.Provider);
const testRegistry = createMutation(() => testRegistryMutationOptions());
const createRegistry = createMutation(() => createRegistryMutationOptions());
let provider = $state<RegistryProvider>(DEFAULT_REGISTRY_PROVIDER);
const registryCreation = new IdempotentSubmission();
const form = createRegistryForm(() => ({
	defaultValues: newRegistryValues(provider),
	schema: newRegistrySchema(provider),
	save: async (values) => {
		const body = {
			registryName: values.registryName,
			...registryBody(values),
		};
		const created = await submitMutation(() =>
			registryCreation.send(body, (headers) =>
				createRegistry.mutateAsync({ body, headers })
			)
		);
		if (created) modal.settle();
	},
}));

const values = form.useSelector((state) => state.values);
const dirty = form.useSelector((state) => state.isDirty);
const submitting = form.useSelector((state) => state.isSubmitting);
const testable = $derived(
	newRegistrySchema(provider).safeParse(values.current).data ?? null
);
const choosing = $derived(steps.current === RegistryStep.Provider);
const title = $derived(
	choosing ? TITLE : REGISTRY_PROVIDER_SPECS[provider].label
);

modal.guard({
	pending: () => submitting.current,
	dirty: () => !choosing && dirty.current,
});

function choose(value: RegistryProvider): void {
	provider = value;
	form.reset();
	steps.go(RegistryStep.Login);
}

function back(): void {
	testRegistry.reset();
	steps.back();
}
</script>

<ModalHeader back={steps.canGoBack ? back : undefined}>{title}</ModalHeader>
<form class="contents" novalidate onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<ModalViewport key={steps.current} direction={steps.direction}>
				{#if choosing}
					<div class="flex flex-col gap-2">
						{#each REGISTRY_PROVIDER_OPTIONS as option (option.value)}
							<ModalChoice
								icon={PROVIDER_CHOICES[option.value].icon}
								title={option.title}
								meta={PROVIDER_CHOICES[option.value].meta}
								onSelect={() => choose(option.value)}
							/>
						{/each}
					</div>
				{:else}
					<RegistryFields {form} {provider} />
				{/if}
			</ModalViewport>
		</ModalBody>
		{#if choosing}
			<ModalFooter />
		{:else}
			<ModalFooter>
				{#snippet leading()}
					{#if testable}
						{const registry = $derived(testable)}
						<Chip
							variant="secondary"
							loading={testRegistry.isPending}
							onclick={() =>
								testRegistry.mutate({ body: registryBody(registry) })}
						>
							Test login
						</Chip>
					{/if}
				{/snippet}
				{#snippet secondary()}
					<Chip variant="secondary" disabled={submitting.current} onclick={back}
						>Back</Chip
					>
				{/snippet}
				{#snippet primary()}
					<form.SubmitButton>Add registry</form.SubmitButton>
				{/snippet}
			</ModalFooter>
		{/if}
	</form.AppForm>
</form>
