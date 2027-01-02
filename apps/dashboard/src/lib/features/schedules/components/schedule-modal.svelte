<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Schedule } from '@snapflow/api-client';
import type { ScheduleFormValues } from '#lib/features/schedules/lib/schedule-form.ts';
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

interface ScheduleModalProps {
	detail: ServiceDetail;
	schedule: Schedule | null;
}

const COMMAND_ROWS = 5;
const COMMAND_PLACEHOLDER = 'php artisan schedule:run';

const ScheduleStep = {
	What: 'what',
	When: 'when',
} as const;

type ScheduleStep = (typeof ScheduleStep)[keyof typeof ScheduleStep];

const WHAT_FIELDS: ReadonlySet<string> = new Set<keyof ScheduleFormValues>([
	'name',
	'description',
	'serviceName',
	'command',
	'shell',
]);
const WHEN_TITLE = 'When it runs';
const STEP_COUNTER = {
	[ScheduleStep.What]: '1 of 2',
	[ScheduleStep.When]: '2 of 2',
} as const satisfies Record<ScheduleStep, string>;
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import {
	createScheduleMutationOptions,
	updateScheduleMutationOptions,
} from '#lib/api/schedules.ts';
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
import {
	SCHEDULE_SHELL_OPTIONS,
	scheduleBody,
	scheduleFormSchema,
	scheduleFormValues,
} from '#lib/features/schedules/lib/schedule-form.ts';
import ComposeServiceField from '#lib/features/services/components/compose-service-field.svelte';
import { TIME_ZONE_OPTIONS } from '#lib/utils/cron.ts';

let { detail, schedule }: ScheduleModalProps = $props();

const modal = useModal();
const steps = new ModalSteps<ScheduleStep>(ScheduleStep.What);
const formStep = new FormStep(
	() => steps.current,
	(active, field) => active === ScheduleStep.When || WHAT_FIELDS.has(field)
);
const create = createMutation(() =>
	createScheduleMutationOptions(detail.serviceId)
);
const update = createMutation(() => updateScheduleMutationOptions());
const title = $derived.by(() => {
	if (steps.current === ScheduleStep.When) return WHEN_TITLE;
	return schedule ? 'Update schedule' : 'Add schedule';
});

const form = createAppForm(() => ({
	defaultValues: scheduleFormValues(detail, schedule),
	validationLogic: revalidateLogic(),
	validators: { onDynamic: formStep.validator(scheduleFormSchema) },
	onSubmit: async ({ value }) => {
		if (steps.current === ScheduleStep.What) {
			steps.go(ScheduleStep.When);
			return;
		}
		const body = scheduleBody(value);
		const saved = await submitMutation(() =>
			schedule
				? update.mutateAsync({ id: schedule.id, body })
				: create.mutateAsync(body)
		);
		if (saved) modal.settle();
	},
}));
const timeZone = form.useSelector((state) => state.values.timezone);
const isDefault = form.useSelector((state) => state.isDefaultValue);
const submitting = form.useSelector((state) => state.isSubmitting);

modal.guard({
	pending: () => submitting.current,
	dirty: () => !isDefault.current,
});
</script>

{#snippet backChip()}
	<Chip variant="secondary" disabled={submitting.current} onclick={steps.back}
		>Back</Chip
	>
{/snippet}

<ModalHeader
	back={steps.canGoBack ? steps.back : undefined}
	step={STEP_COUNTER[steps.current]}
>
	{title}
</ModalHeader>
<form class="contents" onsubmit={formStep.submitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<ModalViewport key={steps.current} direction={steps.direction}>
				{#if steps.current === ScheduleStep.What}
					<p class="text-pretty text-(--text-muted) text-sm">
						Runs a command inside the running container.
					</p>
					<form.AppField name="name">
						{#snippet children(field)}
							<field.TextField label="Name" placeholder="Clean up sessions" />
						{/snippet}
					</form.AppField>
					<form.AppField name="description">
						{#snippet children(field)}
							<field.TextField label="Description (optional)" />
						{/snippet}
					</form.AppField>
					{#if detail.isCompose}
						<form.AppField name="serviceName">
							{#snippet children()}
								<ComposeServiceField
									composeId={detail.serviceId}
									hint="The container the command runs in."
								/>
							{/snippet}
						</form.AppField>
					{/if}
					<form.AppField name="command">
						{#snippet children(field)}
							<field.TextareaField
								label="Command"
								monospace
								rows={COMMAND_ROWS}
								placeholder={COMMAND_PLACEHOLDER}
							/>
						{/snippet}
					</form.AppField>
					<form.AppField name="shell">
						{#snippet children(field)}
							<field.SelectField
								label="Shell"
								options={SCHEDULE_SHELL_OPTIONS}
								hint="Choose sh when the image has no bash."
							/>
						{/snippet}
					</form.AppField>
				{:else}
					<form.AppField name="cronExpression">
						{#snippet children(field)}
							<field.CronField label="Schedule" timeZone={timeZone.current} />
						{/snippet}
					</form.AppField>
					<form.AppField name="timezone">
						{#snippet children(field)}
							<field.SelectField
								label="Time zone"
								searchable
								searchPlaceholder="Search time zones"
								options={TIME_ZONE_OPTIONS}
							/>
						{/snippet}
					</form.AppField>
					<form.AppField name="timeoutSeconds">
						{#snippet children(field)}
							<field.TextField
								label="Timeout (seconds)"
								inputmode="numeric"
								hint="A run that takes longer is stopped and marked as failed."
							/>
						{/snippet}
					</form.AppField>
					<form.AppField name="enabled">
						{#snippet children(field)}
							<field.SwitchField
								label="Run on schedule"
								description="When off, the command only runs when you start it."
							/>
						{/snippet}
					</form.AppField>
				{/if}
			</ModalViewport>
		</ModalBody>
		<ModalFooter
			secondary={steps.current === ScheduleStep.When ? backChip : undefined}
		>
			{#snippet primary()}
				{#if steps.current === ScheduleStep.When}
					<form.SubmitButton
						>{schedule
							? 'Update schedule'
							: 'Create schedule'}</form.SubmitButton
					>
				{:else}
					<Chip type="submit" variant="primary">Next</Chip>
				{/if}
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
