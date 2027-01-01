<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { ServiceStatus } from '@snapflow/api-client';
import {
	STEPPER_RING,
	type StepperRing,
} from '#lib/components/stepper/stepper-layout.svelte';

const FEATURED_COUNT = 4;
const FIRST_PROJECT_NAME = 'My first project';
const STATUS_POLL_MILLISECONDS = 3000;

interface DeployLocation {
	projectId: string;
	environmentId: string;
}

const DEPLOY_STATE = {
	[ServiceStatus.Idle]: { ring: STEPPER_RING.Current, label: 'Queued' },
	[ServiceStatus.Running]: { ring: STEPPER_RING.Current, label: 'Deploying' },
	[ServiceStatus.Done]: { ring: STEPPER_RING.Done, label: 'Running' },
	[ServiceStatus.Error]: {
		ring: STEPPER_RING.Failed,
		label: 'Deployment failed',
	},
} as const satisfies Record<
	ServiceStatus,
	{ ring: StepperRing; label: string }
>;

const NOT_STARTED = {
	ring: STEPPER_RING.Failed,
	label: 'Deployment did not start',
} as const;
</script>

<script lang="ts">
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { watch } from 'runed';
import { tick } from 'svelte';
import {
	allProjectsQueryOptions,
	createProjectMutationOptions,
	projectQueryOptions,
} from '#lib/api/projects.ts';
import { deployServiceMutationOptions } from '#lib/api/services/runtime.ts';
import { serviceQueryOptions } from '#lib/api/services/services.ts';
import {
	deployTemplateMutationOptions,
	templatesQueryOptions,
} from '#lib/api/templates.ts';
import QueryFeedbackState from '#lib/components/feedback/query-feedback-state.svelte';
import { announcer } from '#lib/components/ui/announcer/announcer.svelte.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipRadioCards from '#lib/components/ui/chip/chip-radio-cards.svelte';
import {
	defaultEnvironment,
	newApplicationHref,
	newDockerImageHref,
} from '#lib/features/environments/lib/environment-routes.ts';
import {
	type ServiceLocation,
	ServicePage,
	servicePageHref,
} from '#lib/features/services/lib/navigation/service-routes.ts';
import TemplateLogo from '#lib/features/templates/components/template-logo.svelte';
import { featuredTemplates } from '#lib/features/templates/lib/template-gallery.ts';
import Container from '~icons/keyline-icons/container-two-tone';
import GitBranch from '~icons/keyline-icons/git-branch-two-tone';
import type { OnboardingWizard } from '../state/onboarding-wizard.svelte.ts';
import OnboardingActions from './onboarding-actions.svelte';
import OnboardingTask from './onboarding-task.svelte';
import OnboardingTaskList from './onboarding-task-list.svelte';

let { wizard }: { wizard: OnboardingWizard } = $props();

const templatesQuery = createQuery(() => templatesQueryOptions());
const projectsQuery = createQuery(() => allProjectsQueryOptions());
const firstProjectId = $derived(projectsQuery.data?.[0]?.id);
const firstProject = createQuery(() => ({
	...projectQueryOptions(firstProjectId ?? ''),
	enabled: firstProjectId !== undefined,
}));
const createProject = createMutation(() => createProjectMutationOptions());
const deployTemplate = createMutation(() => deployTemplateMutationOptions());
const deployService = createMutation(() => deployServiceMutationOptions());

const featured = $derived(
	featuredTemplates(templatesQuery.data ?? []).slice(0, FEATURED_COUNT)
);
let chosen = $state<string | null>(null);
const sourcesId = $props.id();
const selected = $derived(
	featured.find((template) => template.id === chosen) ?? featured[0]
);
let deployed = $state.raw<{
	service: ServiceLocation;
	name: string;
	projectId: string;
} | null>(null);
const serviceQuery = createQuery(() => ({
	...serviceQueryOptions(deployed?.service.id ?? ''),
	enabled: deployed !== null,
	refetchInterval: STATUS_POLL_MILLISECONDS,
}));
const serviceStatus = $derived(serviceQuery.data?.status ?? ServiceStatus.Idle);
const notStarted = $derived(
	deployService.isError && serviceStatus === ServiceStatus.Idle
);
const deployState = $derived(
	notStarted ? NOT_STARTED : DEPLOY_STATE[serviceStatus]
);
const missingLocation = $derived.by(() => {
	if (!projectsQuery.data) return projectsQuery;
	return firstProjectId !== undefined && !firstProject.data
		? firstProject
		: null;
});
let taskList = $state<HTMLUListElement | null>(null);

async function focusTasks(): Promise<void> {
	await tick();
	taskList?.focus();
}

watch(
	() => (deployed ? `${deployed.name}: ${deployState.label}` : null),
	(status) => {
		if (status) announcer.announce(status);
	}
);

const busy = $derived(
	missingLocation !== null ||
		createProject.isPending ||
		deployTemplate.isPending ||
		deployService.isPending
);
const options = $derived(
	featured.map((template) => ({
		value: template.id,
		title: template.name,
		meta: template.description,
	}))
);

function locate(project: {
	id: string;
	environments: readonly { id: string; isDefault: boolean }[];
}): DeployLocation | null {
	const environment = defaultEnvironment(project.environments);
	return environment
		? { projectId: project.id, environmentId: environment.id }
		: null;
}

function withLocation(run: (location: DeployLocation) => void): void {
	if (missingLocation) return;
	const existing = firstProject.data;
	if (existing) {
		const location = locate(existing);
		if (location) run(location);
		return;
	}
	createProject.mutate(
		{ name: FIRST_PROJECT_NAME },
		{
			onSuccess: (project) => {
				const location = locate(project);
				if (location) run(location);
			},
		}
	);
}

function deploy(): void {
	const template = selected;
	if (!template || busy) return;
	withLocation((location) =>
		deployTemplate.mutate(
			{
				templateId: template.id,
				body: { environmentId: location.environmentId },
			},
			{
				onSuccess: (service) => {
					deployed = {
						service,
						name: template.name,
						projectId: location.projectId,
					};
					deployService.mutate({ serviceId: service.id });
					void focusTasks();
				},
			}
		)
	);
}

function startFrom(href: (location: DeployLocation) => string): void {
	withLocation((location) => wizard.finish(href(location)));
}
</script>

{#snippet logo(option: { value: string })}
	{const template = $derived(featured.find((item) => item.id === option.value))}
	{#if template}
		<TemplateLogo
			src={template.logoUrl}
			darkSrc={template.logoDarkUrl}
			size="sm"
		/>
	{/if}
{/snippet}

{#if deployed}
	{const service = $derived(deployed.service)}
	{const projectId = $derived(deployed.projectId)}
	<OnboardingTaskList bind:ref={taskList} label="Deployment">
		<OnboardingTask
			ring={STEPPER_RING.Done}
			title={`Created ${deployed.name}`}
			description="Its project holds the services that belong together."
		/>
		<OnboardingTask ring={deployState.ring} title={deployState.label}>
			{#snippet action()}
				{#if notStarted}
					<Chip
						variant="secondary"
						size="compact"
						onclick={() => {
							deployService.mutate({ serviceId: service.id });
							void focusTasks();
						}}
					>
						Deploy again
					</Chip>
				{/if}
				<Chip
					variant="secondary"
					size="compact"
					onclick={() =>
						wizard.finish(
							servicePageHref(service, projectId, ServicePage.Overview)
						)}
				>
					Open service
				</Chip>
			{/snippet}
		</OnboardingTask>
	</OnboardingTaskList>
{:else if missingLocation?.isError}
	<QueryFeedbackState
		query={missingLocation}
		errorMessage="Your projects could not be loaded"
	/>
{:else}
	<ChipRadioCards
		label="Templates"
		{options}
		value={selected?.id}
		onValueChange={(value) => {
			chosen = value;
		}}
		trailing={logo}
	/>
	<fieldset
		aria-labelledby={sourcesId}
		class="flex min-w-0 flex-wrap items-center gap-2"
	>
		<span id={sourcesId} class="text-(--text-muted) text-sm"
			>Or start from</span
		>
		<Chip
			variant="secondary"
			size="compact"
			leftIcon={GitBranch}
			disabled={busy}
			onclick={() =>
				startFrom(({ projectId, environmentId }) =>
					newApplicationHref(projectId, environmentId, 'github')
				)}
		>
			A Git repository
		</Chip>
		<Chip
			variant="secondary"
			size="compact"
			leftIcon={Container}
			disabled={busy}
			onclick={() =>
				startFrom(({ projectId, environmentId }) =>
					newDockerImageHref(projectId, environmentId)
				)}
		>
			A Docker image
		</Chip>
	</fieldset>
{/if}
<OnboardingActions back={wizard.back}>
	{#if deployed}
		<Chip variant="primary" onclick={wizard.next}>Continue</Chip>
	{:else}
		<Chip variant="ghost" onclick={wizard.next}>Do this later</Chip>
		<Chip
			variant="primary"
			loading={busy && !missingLocation?.isError}
			disabled={!selected || busy}
			onclick={deploy}
		>
			{selected ? `Deploy ${selected.name}` : 'Deploy'}
		</Chip>
	{/if}
</OnboardingActions>
