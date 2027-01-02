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
	NotificationChannel,
	NotificationChannelType,
} from '@snapflow/api-client';

interface NotificationModalProps {
	channel: NotificationChannel | null;
}

const RECIPIENTS_HINT = 'Members of this organization with a verified email.';
const HEADERS_HINT = 'Optional. Sent with every POST request.';
const RECIPIENTS_META = 'Organization members';
const FIELD_SEPARATOR = ', ';

const NotificationStep = {
	Provider: 'provider',
	Details: 'details',
	Events: 'events',
} as const;

type NotificationStep =
	(typeof NotificationStep)[keyof typeof NotificationStep];

const STEP_TITLES = {
	[NotificationStep.Provider]: 'Add notification',
	[NotificationStep.Events]: 'Notify me when',
} as const satisfies Record<Exclude<NotificationStep, 'details'>, string>;
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { untrack } from 'svelte';
import {
	createNotificationChannelMutationOptions,
	updateNotificationChannelMutationOptions,
} from '#lib/api/notification-channels.ts';
import { membersQueryOptions } from '#lib/api/organizations/members.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FieldGrid from '#lib/components/form/field-grid.svelte';
import { FormStep } from '#lib/components/form/form-step.svelte.ts';
import { submitMutation } from '#lib/components/form/submit.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalChoice from '#lib/components/ui/modal/modal-choice.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { ModalSteps } from '#lib/components/ui/modal/modal-steps.svelte.ts';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import { NOTIFICATION_EVENTS } from '#lib/features/notifications/lib/notification-channel-events.ts';
import {
	notificationBody,
	notificationFormSchema,
	notificationFormValues,
} from '#lib/features/notifications/lib/notification-channel-form.ts';
import {
	NOTIFICATION_TYPE_OPTIONS,
	NOTIFICATION_TYPE_SPECS,
	visibleNotificationFields,
} from '#lib/features/notifications/lib/notification-channel-types.ts';

let { channel }: NotificationModalProps = $props();

const modal = useModal();

const auth = getAuth();
const create = createMutation(() => createNotificationChannelMutationOptions());
const update = createMutation(() => updateNotificationChannelMutationOptions());

const eventFields: ReadonlySet<string> = new Set(
	NOTIFICATION_EVENTS.map(({ name }) => name)
);
const steps = new ModalSteps<NotificationStep>(
	untrack(() => channel) ? NotificationStep.Details : NotificationStep.Provider
);
const current = $derived(steps.current);
const formStep = new FormStep(
	() => current,
	(active, field) =>
		active === NotificationStep.Events || !eventFields.has(field)
);
const form = createAppForm(() => ({
	defaultValues: notificationFormValues(channel),
	validationLogic: revalidateLogic(),
	validators: { onDynamic: formStep.validator(notificationFormSchema) },
	onSubmit: async ({ value }) => {
		if (current !== NotificationStep.Events) {
			steps.go(NotificationStep.Events);
			return;
		}
		const body = notificationBody(value);
		const saved = await submitMutation(() =>
			channel ? update.mutateAsync({ channel, body }) : create.mutateAsync(body)
		);
		if (saved) modal.settle();
	},
}));
const values = form.useSelector((state) => state.values);
const type = $derived(values.current.type);
const spec = $derived(NOTIFICATION_TYPE_SPECS[type]);
const fields = $derived(
	visibleNotificationFields(type, values.current.priority)
);
const membersQuery = createQuery(() => ({
	...membersQueryOptions(auth.activeOrganizationId ?? ''),
	enabled: Boolean(spec.recipients && auth.activeOrganizationId),
}));
const { toAddresses: savedRecipients } = $derived(
	notificationFormValues(channel)
);
const recipientOptions = $derived(
	[
		...new Set([
			...(membersQuery.data ?? []).map(({ user }) => user.email),
			...savedRecipients,
		]),
	].map((email) => ({ value: email, label: email }))
);
const isDefault = form.useSelector((state) => state.isDefaultValue);
const submitting = form.useSelector((state) => state.isSubmitting);
const submitForm = formStep.submitHandler(form);
const title = $derived.by(() => {
	if (current !== NotificationStep.Details) return STEP_TITLES[current];
	return channel ? `Update ${spec.label} notification` : spec.label;
});

modal.guard({
	pending: () => submitting.current,
	dirty: () => !isDefault.current,
});

function providerMeta(value: NotificationChannelType): string {
	const typeSpec = NOTIFICATION_TYPE_SPECS[value];
	const required = typeSpec.fields
		.filter(({ optional, emergencyOnly }) => !(optional || emergencyOnly))
		.map(({ label }) => label);
	return required.length > 0 ? required.join(FIELD_SEPARATOR) : RECIPIENTS_META;
}

function choose(value: NotificationChannelType): void {
	form.setFieldValue('type', value);
	steps.go(NotificationStep.Details);
}

function submit(event: SubmitEvent & { currentTarget: HTMLFormElement }): void {
	if (current === NotificationStep.Provider) {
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
			<ModalViewport key={current} direction={steps.direction}>
				{#if current === NotificationStep.Provider}
					<div class="flex flex-col gap-2">
						{#each NOTIFICATION_TYPE_OPTIONS as option (option.value)}
							<ModalChoice
								icon={option.icon}
								title={option.title}
								meta={providerMeta(option.value)}
								onSelect={() => choose(option.value)}
							/>
						{/each}
					</div>
				{:else if current === NotificationStep.Events}
					<FieldGrid>
						{#each NOTIFICATION_EVENTS as item (item.name)}
							<form.AppField name={item.name}>
								{#snippet children(field)}
									<field.SwitchField
										class="surface-card rounded-xl px-4 py-3"
										label={item.label}
										description={item.description}
									/>
								{/snippet}
							</form.AppField>
						{/each}
					</FieldGrid>
				{:else}
					<form.AppField name="name">
						{#snippet children(field)}
							<field.TextField
								label="Name"
								placeholder="Production alerts"
								autocomplete="off"
							/>
						{/snippet}
					</form.AppField>
					{#each fields as item (item.name)}
						<form.AppField name={item.name}>
							{#snippet children(field)}
								<field.TextField
									label={item.optional
										? `${item.label} (optional)`
										: item.label}
									placeholder={item.placeholder}
									hint={item.hint}
									secret={item.secret}
									autocomplete="off"
								/>
							{/snippet}
						</form.AppField>
					{/each}
					{#if spec.recipients}
						<form.AppField name="toAddresses">
							{#snippet children(field)}
								<field.MultiSelectField
									label="Recipients"
									placeholder="Select members"
									hint={RECIPIENTS_HINT}
									options={recipientOptions}
									searchable
								/>
							{/snippet}
						</form.AppField>
					{/if}
					{#if spec.headers}
						<form.AppField name="headers">
							{#snippet children(field)}
								<field.KeyValueField
									label="Headers"
									keyPlaceholder="Authorization"
									valuePlaceholder="Bearer token"
									hint={HEADERS_HINT}
									concealValues
								/>
							{/snippet}
						</form.AppField>
					{/if}
					{#if spec.decoration}
						<form.AppField name="decoration">
							{#snippet children(field)}
								<field.SwitchField
									label="Decoration"
									description="Decorate the notification with emojis."
								/>
							{/snippet}
						</form.AppField>
					{/if}
				{/if}
			</ModalViewport>
		</ModalBody>
		{#if current === NotificationStep.Provider}
			<ModalFooter />
		{:else}
			<ModalFooter secondary={steps.canGoBack ? backAction : undefined}>
				{#snippet primary()}
					{#if current === NotificationStep.Events}
						<form.SubmitButton
							>{channel
								? 'Update notification'
								: 'Create notification'}</form.SubmitButton
						>
					{:else}
						<Chip type="submit" variant="primary">Next</Chip>
					{/if}
				{/snippet}
			</ModalFooter>
		{/if}
	</form.AppForm>
</form>
