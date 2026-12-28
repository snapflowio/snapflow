<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import {
	CREDENTIAL_ASSIGNABLE_STATEMENT,
	PROJECT_CREDENTIAL_STATEMENT,
} from '@snapflow/organization-access';
import { API_KEY_NAME_MAX_LENGTH } from '@snapflow/schemas/auth/constants/api-key.constants';
import {
	permissionKey,
	scopeResources,
} from '#lib/features/organizations/lib/organization-resources.ts';
import type { ApiKeyCreation } from '#lib/features/organizations/state/api-key-creation.svelte.ts';

const COPY_FIRST_REASON = 'Copy the key first';
const PROJECTS_PLACEHOLDER = 'Choose projects';
const SCOPE_RESOURCES = scopeResources(CREDENTIAL_ASSIGNABLE_STATEMENT);
const PROJECT_SCOPE_RESOURCES = scopeResources(PROJECT_CREDENTIAL_STATEMENT);
const ACCESS_FIELDS = ['scopes', 'projects'] as const;

const CreateApiKeyStep = {
	Details: 'details',
	Access: 'access',
	Created: 'created',
} as const;

type CreateApiKeyStep =
	(typeof CreateApiKeyStep)[keyof typeof CreateApiKeyStep];

const STEP_TITLES = {
	[CreateApiKeyStep.Details]: 'Create API key',
	[CreateApiKeyStep.Access]: 'Access',
	[CreateApiKeyStep.Created]: 'API key created',
} as const satisfies Record<CreateApiKeyStep, string>;

interface CreateApiKeyModalProps {
	creation: ApiKeyCreation;
}
</script>

<script lang="ts">
import ShieldCheck from '@lucide/svelte/icons/shield-check';
import { revalidateLogic } from '@tanstack/svelte-form';
import QueryView from '#lib/components/feedback/query-view.svelte';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FieldError from '#lib/components/form/field-error.svelte';
import { firstFieldError } from '#lib/components/form/field-errors.ts';
import { formSubmitHandler } from '#lib/components/form/submit.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import {
	chipFieldSurfaceClass,
	chipFieldTextClass,
} from '#lib/components/ui/chip/chip-chrome.ts';
import ChipRadioCards from '#lib/components/ui/chip/chip-radio-cards.svelte';
import CopyCodeButton from '#lib/components/ui/clipboard/copy-code-button.svelte';
import SecretReveal from '#lib/components/ui/clipboard/secret-reveal.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalChoice from '#lib/components/ui/modal/modal-choice.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { ModalSteps } from '#lib/components/ui/modal/modal-steps.svelte.ts';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import ApiKeyReviewSection from '#lib/features/organizations/components/api-keys/api-key-review.svelte';
import ApiKeyScopePicker from '#lib/features/organizations/components/api-keys/api-key-scope-picker.svelte';
import {
	API_KEY_VARIABLE,
	type ApiKeyReview,
	accessOptions,
	accessSummary,
	type CreateApiKeyValues,
	createApiKeySchema,
	DEFAULT_API_KEY_VALUES,
	EXPIRATION_OPTIONS,
	isProjectScoped,
	isRestricted,
	PROJECT_SCOPE_OPTIONS,
	ProjectScope,
	permissionSummary,
	toApiKeyReview,
	toCreateApiKeyBody,
} from '#lib/features/organizations/lib/api-key-form.ts';
import { isProjectCredentialScope } from '#lib/features/organizations/lib/api-key-permissions.ts';
import { cn } from '#lib/utils/utils.ts';

let { creation }: CreateApiKeyModalProps = $props();

const modalId = $props.id();
const permissionsErrorId = `${modalId}-permissions-error`;
const modal = useModal();
const steps = new ModalSteps<CreateApiKeyStep>(CreateApiKeyStep.Details);
let secret = $state<string | null>(null);
let review = $state<ApiKeyReview | null>(null);
let copied = $state(false);

const allScopes = $derived(creation.scopeOptions.map((option) => option.value));
const grantable = $derived(new Set(allScopes));
const usage = $derived(`export ${API_KEY_VARIABLE}=${secret ?? ''}`);
const created = $derived(steps.current === CreateApiKeyStep.Created);

const form = createAppForm(() => ({
	defaultValues: DEFAULT_API_KEY_VALUES,
	validationLogic: revalidateLogic(),
	validators: { onDynamic: createApiKeySchema },
	onSubmit: async ({ value }) => {
		const key = await creation.createKey(toCreateApiKeyBody(value, allScopes));
		if (key === null) return;
		secret = key;
		review = toApiKeyReview(value, allScopes);
		steps.go(CreateApiKeyStep.Created);
	},
}));

const status = form.useSelector((state) => ({
	submitting: state.isSubmitting,
	dirty: !state.isDefaultValue,
	restricted: isRestricted(state.values),
	projectScoped: isProjectScoped(state.values),
	permissions: permissionSummary(state.values.scopes),
	access: accessSummary(state.values),
}));

const submitForm = formSubmitHandler(form);

modal.guard({
	pending: () => status.current.submitting,
	dirty: () => !created && status.current.dirty,
	dismissible: () => !created || copied,
});

async function submit(
	event: SubmitEvent & { currentTarget: EventTarget & HTMLFormElement }
): Promise<void> {
	await submitForm(event);
	if (steps.current === CreateApiKeyStep.Created) return;
	if (hasErrors('name')) steps.backTo(CreateApiKeyStep.Details);
	else if (ACCESS_FIELDS.some(hasErrors)) steps.go(CreateApiKeyStep.Access);
}

function hasErrors(field: keyof CreateApiKeyValues): boolean {
	return (form.getFieldMeta(field)?.errors.length ?? 0) > 0;
}

function changeProjectScope(projectScope: ProjectScope): void {
	form.setFieldValue('projectScope', projectScope);
	if (projectScope === ProjectScope.Selected) {
		form.setFieldValue('scopes', (scopes) =>
			scopes.filter(isProjectCredentialScope)
		);
	}
}

function isGrantable(resource: string, action: string): boolean {
	return grantable.has(permissionKey(resource, action));
}
</script>

{#snippet backAction()}
	<Chip disabled={status.current.submitting} onclick={steps.back}>Back</Chip>
{/snippet}

{#snippet createAction()}
	<Chip loading={status.current.submitting} type="submit" variant="primary">
		Create API key
	</Chip>
{/snippet}

<ModalHeader
	back={steps.current === CreateApiKeyStep.Access ? steps.back : undefined}
>
	{STEP_TITLES[steps.current]}
</ModalHeader>
<form class="contents" novalidate onsubmit={created ? undefined : submit}>
	<ModalBody>
		<ModalViewport key={steps.current} direction={steps.direction}>
			{#if steps.current === CreateApiKeyStep.Details}
				<div class="grid gap-4 sm:grid-cols-2">
					<form.AppField name="name">
						{#snippet children(field)}
							<field.TextField
								label="Name"
								placeholder="Production deploys"
								maxlength={API_KEY_NAME_MAX_LENGTH}
								autocomplete="off"
								required
							/>
						{/snippet}
					</form.AppField>
					<form.AppField name="expiration">
						{#snippet children(field)}
							<field.SelectField
								label="Expires after"
								options={EXPIRATION_OPTIONS}
							/>
						{/snippet}
					</form.AppField>
				</div>
				<ModalChoice
					icon={ShieldCheck}
					title="Access"
					meta={status.current.access}
					onSelect={() => steps.go(CreateApiKeyStep.Access)}
				/>
			{:else if steps.current === CreateApiKeyStep.Access}
				{#if creation.canReadProjects}
					<form.AppField name="projectScope">
						{#snippet children(field)}
							<ModalField label="Projects">
								<ChipRadioCards
									label="Projects"
									options={PROJECT_SCOPE_OPTIONS}
									value={field.state.value}
									onValueChange={changeProjectScope}
								/>
							</ModalField>
						{/snippet}
					</form.AppField>
					{#if status.current.projectScoped}
						<QueryView
							query={creation.projectsQuery}
							errorMessage="Couldn't load projects"
							loadingMessage="Loading projects"
						>
							<form.AppField name="projects">
								{#snippet children(field)}
									<field.MultiSelectField
										label="Choose projects"
										options={creation.projectOptions ?? []}
										placeholder={PROJECTS_PLACEHOLDER}
										searchable
									/>
								{/snippet}
							</form.AppField>
						</QueryView>
					{/if}
				{/if}
				<form.AppField name="access">
					{#snippet children(field)}
						<ModalField label="Permissions">
							<ChipRadioCards
								label="Permissions"
								options={accessOptions(status.current.projectScoped)}
								value={field.state.value}
								onValueChange={field.handleChange}
							/>
						</ModalField>
					{/snippet}
				</form.AppField>
				{#if status.current.restricted}
					<form.AppField name="scopes">
						{#snippet children(field)}
							<div class="flex flex-col gap-2">
								<p class="text-(--text-muted) text-sm tabular-nums">
									{status.current.permissions}
								</p>
								<ApiKeyScopePicker
									resources={status.current.projectScoped
										? PROJECT_SCOPE_RESOURCES
										: SCOPE_RESOURCES}
									value={field.state.value}
									onChange={field.handleChange}
									{isGrantable}
									describedBy={firstFieldError(field.state.meta.errors)
										? permissionsErrorId
										: undefined}
								/>
								{#if firstFieldError(field.state.meta.errors)}
									<FieldError
										id={permissionsErrorId}
										errors={field.state.meta.errors}
									/>
								{/if}
							</div>
						{/snippet}
					</form.AppField>
				{/if}
			{:else if secret !== null}
				{#if review}
					<ApiKeyReviewSection {review} />
				{/if}
				<SecretReveal value={secret} onCopied={() => (copied = true)} />
				<ModalField label="Use it from a shell">
					<div
						class={cn(
							'flex h-10 w-full items-center gap-2 overflow-hidden pr-1 pl-3',
							chipFieldSurfaceClass
						)}
					>
						<code class={cn(chipFieldTextClass, 'flex-1 truncate font-mono')}>
							export {API_KEY_VARIABLE}=…
						</code>
						<CopyCodeButton code={usage} label="Copy export command" />
					</div>
				</ModalField>
			{/if}
		</ModalViewport>
	</ModalBody>
	{#if steps.current === CreateApiKeyStep.Details}
		<ModalFooter primary={createAction} />
	{:else if steps.current === CreateApiKeyStep.Access}
		<ModalFooter secondary={backAction} primary={createAction} />
	{:else}
		<ModalFooter cancel={false}>
			{#snippet primary()}
				<Chip
					variant="primary"
					disabledReason={copied ? undefined : COPY_FIRST_REASON}
					onclick={() => modal.settle()}
				>
					Done
				</Chip>
			{/snippet}
		</ModalFooter>
	{/if}
</form>
