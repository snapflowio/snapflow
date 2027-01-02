<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { QUOTA_INCREASE_REQUEST_LIMITS } from '@snapflow/schemas/organization/constants/quota-increase-request.constants';
import * as z from 'zod';
import { wholeNumberText } from '#lib/utils/format.ts';

const USE_CASE_ROWS = 5;
const quantity = wholeNumberText();

const requestSchema = z.object({
	requestedCpu: quantity,
	requestedMemory: quantity,
	requestedDisk: quantity,
	requestedGpu: quantity,
	useCase: z
		.string()
		.trim()
		.min(
			QUOTA_INCREASE_REQUEST_LIMITS.useCaseMinimumLength,
			`Describe your use case in at least ${QUOTA_INCREASE_REQUEST_LIMITS.useCaseMinimumLength} characters`
		)
		.max(QUOTA_INCREASE_REQUEST_LIMITS.useCaseMaximumLength),
});

type RequestValues = z.infer<typeof requestSchema>;

const RequestStep = {
	Resources: 'resources',
	UseCase: 'use-case',
} as const;

type RequestStep = (typeof RequestStep)[keyof typeof RequestStep];

const STEP_TITLES = {
	[RequestStep.Resources]: 'Request higher limits',
	[RequestStep.UseCase]: 'Use case',
} as const satisfies Record<RequestStep, string>;

const QUANTITY_FIELDS = [
	{ name: 'requestedCpu', label: 'vCPUs in total', placeholder: '200' },
	{
		name: 'requestedMemory',
		label: 'Memory in total (GiB)',
		placeholder: '400',
	},
	{ name: 'requestedDisk', label: 'Disk in total (GiB)', placeholder: '1000' },
	{ name: 'requestedGpu', label: 'GPUs in total', placeholder: '2' },
] as const satisfies readonly {
	name: keyof RequestValues;
	label: string;
	placeholder: string;
}[];

const RESOURCE_FIELDS: ReadonlySet<string> = new Set(
	QUANTITY_FIELDS.map(({ name }) => name)
);

const EMPTY_REQUEST: RequestValues = {
	requestedCpu: '',
	requestedMemory: '',
	requestedDisk: '',
	requestedGpu: '0',
	useCase: '',
};
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import { createQuotaIncreaseRequestMutationOptions } from '#lib/api/organizations/limits.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import { FormStep } from '#lib/components/form/form-step.svelte.ts';
import { submitMutation } from '#lib/components/form/submit.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { ModalSteps } from '#lib/components/ui/modal/modal-steps.svelte.ts';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';

const modal = useModal();
const steps = new ModalSteps<RequestStep>(RequestStep.Resources);
const create = createMutation(() =>
	createQuotaIncreaseRequestMutationOptions()
);
const formStep = new FormStep(
	() => steps.current,
	(active, field) =>
		active === RequestStep.UseCase || RESOURCE_FIELDS.has(field)
);
const form = createAppForm(() => ({
	defaultValues: EMPTY_REQUEST,
	validationLogic: revalidateLogic(),
	validators: { onDynamic: formStep.validator(requestSchema) },
	onSubmit: async ({ value }) => {
		if (steps.current === RequestStep.Resources) {
			steps.go(RequestStep.UseCase);
			return;
		}
		const sent = await submitMutation(() =>
			create.mutateAsync({
				requestedCpu: Number(value.requestedCpu),
				requestedMemory: Number(value.requestedMemory),
				requestedDisk: Number(value.requestedDisk),
				requestedGpu: Number(value.requestedGpu),
				useCase: value.useCase.trim(),
			})
		);
		if (sent) modal.settle();
	},
}));
const status = form.useSelector((state) => ({
	dirty: state.isDirty,
	submitting: state.isSubmitting,
}));

modal.guard({
	pending: () => status.current.submitting,
	dirty: () => status.current.dirty,
});
</script>

<ModalHeader
	back={steps.current === RequestStep.UseCase ? steps.back : undefined}
	>{STEP_TITLES[steps.current]}</ModalHeader
>
<form class="contents" novalidate onsubmit={formStep.submitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<ModalViewport key={steps.current} direction={steps.direction}>
				{#if steps.current === RequestStep.Resources}
					<p class="text-(--text-muted) text-sm">
						Snapflow reviews the request and emails you the outcome.
					</p>
					<div class="grid grid-cols-1 gap-x-3 gap-y-6 sm:grid-cols-2">
						{#each QUANTITY_FIELDS as quantityField (quantityField.name)}
							<form.AppField name={quantityField.name}>
								{#snippet children(field)}
									<field.TextField
										label={quantityField.label}
										placeholder={quantityField.placeholder}
										inputmode="numeric"
										autocomplete="off"
									/>
								{/snippet}
							</form.AppField>
						{/each}
					</div>
				{:else}
					<form.AppField name="useCase">
						{#snippet children(field)}
							<field.TextareaField
								label="Use case"
								placeholder="What you run on Snapflow, and why you need more"
								rows={USE_CASE_ROWS}
								maxlength={QUOTA_INCREASE_REQUEST_LIMITS.useCaseMaximumLength}
							/>
						{/snippet}
					</form.AppField>
				{/if}
			</ModalViewport>
		</ModalBody>
		{#if steps.current === RequestStep.Resources}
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
						disabled={status.current.submitting}
						onclick={steps.back}
					>
						Back
					</Chip>
				{/snippet}
				{#snippet primary()}
					<form.SubmitButton>Send request</form.SubmitButton>
				{/snippet}
			</ModalFooter>
		{/if}
	</form.AppForm>
</form>
