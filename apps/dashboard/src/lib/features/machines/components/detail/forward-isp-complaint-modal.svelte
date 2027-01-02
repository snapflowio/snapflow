<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const ForwardStep = {
	Traffic: 'traffic',
	Complaint: 'complaint',
	Result: 'result',
} as const;

type ForwardStep = (typeof ForwardStep)[keyof typeof ForwardStep];

const STEP_TITLES = {
	[ForwardStep.Traffic]: 'Forward ISP complaint',
	[ForwardStep.Complaint]: 'Complaint',
	[ForwardStep.Result]: 'Complaint forwarded',
} as const satisfies Record<ForwardStep, string>;

const FORWARD_FAILED = 'Could not forward the complaint';

interface ForwardIspComplaintModalProps {
	complaints: MachineIspComplaints;
}
</script>

<script lang="ts">
import type { IspComplaint } from '@snapflow/api-client';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import { FormStep } from '#lib/components/form/form-step.svelte.ts';
import Badge from '#lib/components/ui/badge.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { ModalSteps } from '#lib/components/ui/modal/modal-steps.svelte.ts';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import {
	ISP_COMPLAINT_DEFAULTS,
	ISP_COMPLAINT_TEXT_ROWS,
	ISP_PROTOCOL_OPTIONS,
	ISP_TRAFFIC_FIELDS,
	ispComplaintSchema,
	ispOutcomeCopy,
	toCreateIspComplaint,
} from '#lib/features/machines/lib/detail/isp-complaint.ts';
import type { MachineIspComplaints } from '#lib/features/machines/state/machine-isp-complaints.svelte.ts';
import Download from '~icons/keyline-icons/download-two-tone';

let { complaints }: ForwardIspComplaintModalProps = $props();

const modal = useModal();
const steps = new ModalSteps<ForwardStep>(ForwardStep.Traffic);
let result = $state.raw<IspComplaint | null>(null);

const formStep = new FormStep(
	() => steps.current,
	(active, field) =>
		active === ForwardStep.Complaint || ISP_TRAFFIC_FIELDS.has(field)
);
const form = createAppForm(() => ({
	defaultValues: ISP_COMPLAINT_DEFAULTS,
	validationLogic: revalidateLogic(),
	validators: { onDynamic: formStep.validator(ispComplaintSchema) },
	onSubmit: async ({ value }) => {
		if (steps.current === ForwardStep.Traffic) {
			steps.go(ForwardStep.Complaint);
			return;
		}
		const forwarded = await modal.run(
			() =>
				complaints.forward.mutateAsync(
					toCreateIspComplaint(ispComplaintSchema.parse(value))
				),
			FORWARD_FAILED
		);
		if (!forwarded) return;
		result = forwarded;
		steps.go(ForwardStep.Result);
	},
}));
const dirty = form.useSelector((state) => state.isDirty);

modal.guard({
	pending: () => complaints.forward.isPending,
	dirty: () => dirty.current && result === null,
});

function download(): void {
	if (result) complaints.download(result);
}
</script>

<ModalHeader
	back={steps.current === ForwardStep.Complaint ? steps.back : undefined}
	>{STEP_TITLES[steps.current]}</ModalHeader
>
<form class="contents" novalidate onsubmit={formStep.submitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<ModalViewport key={steps.current} direction={steps.direction}>
				{#if steps.current === ForwardStep.Result && result}
					{const outcome = $derived(ispOutcomeCopy(result))}
					<div class="flex flex-col items-start gap-2">
						<Badge size="sm" variant={outcome.variant}>{outcome.label}</Badge>
						<p class="text-(--text-primary) text-sm">{outcome.description}</p>
					</div>
				{:else if steps.current === ForwardStep.Traffic}
					<p class="text-(--text-muted) text-sm">
						The statement you get names no customer.
					</p>
					<form.AppField name="sourceAddress">
						{#snippet children(field)}
							<field.TextField
								label="Your public IP address"
								inputmode="decimal"
								monospace
							/>
						{/snippet}
					</form.AppField>
					<form.AppField name="destinationAddress">
						{#snippet children(field)}
							<field.TextField
								label="Destination address"
								inputmode="decimal"
								monospace
							/>
						{/snippet}
					</form.AppField>
					<div class="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2">
						<form.AppField name="destinationPort">
							{#snippet children(field)}
								<field.TextField
									label="Destination port (optional)"
									inputmode="numeric"
									monospace
								/>
							{/snippet}
						</form.AppField>
						<form.AppField name="protocol">
							{#snippet children(field)}
								<field.SelectField
									label="Protocol"
									options={ISP_PROTOCOL_OPTIONS}
								/>
							{/snippet}
						</form.AppField>
					</div>
				{:else}
					<div class="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2">
						<form.AppField name="observedFrom">
							{#snippet children(field)}
								<field.TextField
									label="Traffic started (your local time)"
									type="datetime-local"
								/>
							{/snippet}
						</form.AppField>
						<form.AppField name="observedUntil">
							{#snippet children(field)}
								<field.TextField
									label="Traffic ended (your local time)"
									type="datetime-local"
								/>
							{/snippet}
						</form.AppField>
					</div>
					<form.AppField name="complaintText">
						{#snippet children(field)}
							<field.TextareaField
								label="Complaint text"
								rows={ISP_COMPLAINT_TEXT_ROWS}
							/>
						{/snippet}
					</form.AppField>
				{/if}
			</ModalViewport>
		</ModalBody>
		{#if steps.current === ForwardStep.Result}
			<ModalFooter cancelLabel="Done">
				{#snippet primary()}
					<Chip
						loading={complaints.statement.isPending}
						variant="primary"
						leftIcon={Download}
						onclick={download}
					>
						Download statement
					</Chip>
				{/snippet}
			</ModalFooter>
		{:else if steps.current === ForwardStep.Traffic}
			<ModalFooter>
				{#snippet primary()}
					<form.SubmitButton>Next</form.SubmitButton>
				{/snippet}
			</ModalFooter>
		{:else}
			<ModalFooter>
				{#snippet secondary()}
					<Chip
						variant="secondary"
						disabled={modal.pending}
						onclick={steps.back}
						>Back</Chip
					>
				{/snippet}
				{#snippet primary()}
					<form.SubmitButton loading={modal.pending}>Forward</form.SubmitButton>
				{/snippet}
			</ModalFooter>
		{/if}
	</form.AppForm>
</form>
