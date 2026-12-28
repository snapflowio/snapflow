<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { WebhookEndpoint } from '@snapflow/api-client';
import type {
	RevealedWebhookSecret,
	WebhookEndpointActions,
} from '#lib/features/webhooks/state/webhook-endpoint-actions.svelte.ts';

const EndpointStep = {
	Details: 'details',
	Events: 'events',
	Secret: 'secret',
} as const;

type EndpointStep = (typeof EndpointStep)[keyof typeof EndpointStep];

const STEP_TITLES = {
	[EndpointStep.Events]: 'Events',
	[EndpointStep.Secret]: 'Endpoint added',
} as const satisfies Record<Exclude<EndpointStep, 'details'>, string>;

const ALL_EVENTS_LABEL = 'All events';
const NO_EVENTS_REASON = 'Select at least one event';
const COPY_FIRST_REASON = 'Copy the secret first';
const SIGNATURE_HINT =
	'Verify the webhook-signature header with any Standard Webhooks library.';

interface WebhookEndpointFormModalProps {
	actions: WebhookEndpointActions;
	endpoint: WebhookEndpoint | null;
}
</script>

<script lang="ts">
import { WEBHOOK_ENDPOINT_LIMITS } from '@snapflow/schemas/webhook/constants/webhook.constants';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import LabeledCheckbox from '#lib/components/ui/checkbox/labeled-checkbox.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import SecretReveal from '#lib/components/ui/clipboard/secret-reveal.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { ModalSteps } from '#lib/components/ui/modal/modal-steps.svelte.ts';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import {
	type WebhookEndpointFormValues,
	webhookEndpointFormSchema,
	webhookEndpointFormValues,
} from '#lib/features/webhooks/lib/webhook-endpoint-form.ts';
import {
	WEBHOOK_EVENT_GROUPS,
	WEBHOOK_EVENT_LABEL,
	WEBHOOK_EVENT_TYPES,
} from '#lib/features/webhooks/lib/webhook-events.ts';

type WebhookEventType = WebhookEndpointFormValues['eventTypes'][number];

let { actions, endpoint }: WebhookEndpointFormModalProps = $props();

const modal = useModal();
const steps = new ModalSteps<EndpointStep>(EndpointStep.Details);
let created = $state.raw<RevealedWebhookSecret | null>(null);
let copied = $state(false);

const title = $derived.by(() => {
	if (steps.current !== EndpointStep.Details) return STEP_TITLES[steps.current];
	return endpoint ? 'Edit webhook endpoint' : 'Add webhook endpoint';
});

const form = createAppForm(() => ({
	defaultValues: webhookEndpointFormValues(endpoint),
	validationLogic: revalidateLogic(),
	validators: { onDynamic: webhookEndpointFormSchema },
	onSubmit: async ({ value }) => {
		let revealed: RevealedWebhookSecret | null = null;
		const saved = await submitMutation(async () => {
			revealed = await actions.save(endpoint, value);
		});
		if (!saved) return;
		if (revealed === null) {
			modal.settle();
			return;
		}
		created = revealed;
		steps.go(EndpointStep.Secret);
	},
}));

const eventTypes = form.useSelector((state) => state.values.eventTypes);
const isDefault = form.useSelector((state) => state.isDefaultValue);
const submitting = form.useSelector((state) => state.isSubmitting);
const eventsLabel = $derived(
	eventTypes.current.length === WEBHOOK_EVENT_TYPES.length
		? ALL_EVENTS_LABEL
		: `${eventTypes.current.length} of ${WEBHOOK_EVENT_TYPES.length}`
);

modal.guard({
	pending: () => submitting.current,
	dirty: () => created === null && !isDefault.current,
	dismissible: () => created === null || copied,
});

function toggled(
	selected: readonly WebhookEventType[],
	type: WebhookEventType,
	checked: boolean
): WebhookEventType[] {
	return WEBHOOK_EVENT_TYPES.filter((candidate) =>
		candidate === type ? checked : selected.includes(candidate)
	);
}
</script>

{#snippet changeEvents()}
	<Chip
		size="compact"
		variant="ghost"
		aria-label="Change events"
		onclick={() => steps.go(EndpointStep.Events)}
	>
		Change
	</Chip>
{/snippet}

<ModalHeader
	back={steps.current === EndpointStep.Events ? steps.back : undefined}
>
	{title}
</ModalHeader>
<form class="contents" onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<ModalViewport key={steps.current} direction={steps.direction}>
				{#if steps.current === EndpointStep.Secret && created}
					<SecretReveal
						value={created.secret}
						onCopied={() => {
							copied = true;
						}}
					/>
					<p class="text-(--text-subtle) text-xs">{SIGNATURE_HINT}</p>
				{:else if steps.current === EndpointStep.Events}
					<form.Field name="eventTypes">
						{#snippet children(field)}
							<div class="flex gap-2">
								<Chip
									size="compact"
									variant="ghost"
									aria-label="Select all events"
									onclick={() => field.handleChange([...WEBHOOK_EVENT_TYPES])}
								>
									Select all
								</Chip>
								<Chip
									size="compact"
									variant="ghost"
									aria-label="Clear events"
									onclick={() => field.handleChange([])}
								>
									Clear
								</Chip>
							</div>
							<div
								class="flex flex-col divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface-3"
							>
								{#each WEBHOOK_EVENT_GROUPS as group (group.label)}
									<fieldset class="m-0 min-w-0 border-0 p-4">
										<legend
											class="float-left mb-3 w-full font-medium text-(--text-muted) text-xs"
										>
											{group.label}
										</legend>
										<div class="clear-left flex flex-col gap-3">
											{#each group.eventTypes as eventType (eventType)}
												<LabeledCheckbox
													checked={field.state.value.includes(eventType)}
													onCheckedChange={(checked) =>
														field.handleChange(
															toggled(field.state.value, eventType, checked)
														)}
												>
													{WEBHOOK_EVENT_LABEL[eventType]}
												</LabeledCheckbox>
											{/each}
										</div>
									</fieldset>
								{/each}
							</div>
						{/snippet}
					</form.Field>
				{:else}
					<form.AppField name="url">
						{#snippet children(field)}
							<field.TextField
								label="Endpoint URL"
								placeholder="https://example.com/webhooks/snapflow"
								maxlength={WEBHOOK_ENDPOINT_LIMITS.URL_MAX_LENGTH}
								autocomplete="off"
								required
							/>
						{/snippet}
					</form.AppField>
					<form.AppField name="description">
						{#snippet children(field)}
							<field.TextField
								label="Description (optional)"
								placeholder="Production event consumer"
								maxlength={WEBHOOK_ENDPOINT_LIMITS.DESCRIPTION_MAX_LENGTH}
								autocomplete="off"
							/>
						{/snippet}
					</form.AppField>
					<KeyValueRow
						align="end"
						label="Events"
						value={eventsLabel}
						action={changeEvents}
					/>
				{/if}
			</ModalViewport>
		</ModalBody>
		{#if steps.current === EndpointStep.Secret}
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
		{:else if steps.current === EndpointStep.Events}
			<ModalFooter cancel={false}>
				{#snippet primary()}
					<Chip
						variant="primary"
						disabledReason={eventTypes.current.length === 0
							? NO_EVENTS_REASON
							: undefined}
						onclick={steps.back}
					>
						Done
					</Chip>
				{/snippet}
			</ModalFooter>
		{:else}
			<ModalFooter>
				{#snippet primary()}
					<form.SubmitButton>
						{endpoint ? 'Save' : 'Add endpoint'}
					</form.SubmitButton>
				{/snippet}
			</ModalFooter>
		{/if}
	</form.AppForm>
</form>
