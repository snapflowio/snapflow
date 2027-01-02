<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';
import type { BackupFormValues } from '#lib/features/backups/lib/backup-form.ts';

interface BackupModalProps {
	kind: BackupKind;
	editing: boolean;
	values: BackupFormValues;
	destinations: readonly ChipOption[];
	volumes?: readonly ChipOption[];
	composeId?: string | null;
	turnOffRequired?: boolean;
	onSave: (values: BackupFormValues) => Promise<unknown>;
}

const BackupStep = {
	Source: 'source',
	Schedule: 'schedule',
	Retention: 'retention',
} as const;

type BackupStep = (typeof BackupStep)[keyof typeof BackupStep];

const DESCRIPTION: Readonly<Record<BackupKind, string>> = {
	[BackupKind.Database]:
		'Dumps the database on a schedule and uploads the file to your destination.',
	[BackupKind.Volume]:
		'Archives the files of a volume on a schedule and uploads them to your destination.',
};
const UNLIMITED_PLACEHOLDER = 'No limit';
const SCHEDULE_TITLE = 'Schedule';
const RETENTION_TITLE = 'Retention and alerts';
const SOURCE_FIELDS: ReadonlySet<string> = new Set([
	'connection',
	'source',
	'name',
	'destinationId',
	'prefix',
] satisfies readonly (keyof BackupFormValues)[]);
const SCHEDULE_FIELDS: readonly (keyof BackupFormValues)[] = [
	'cronExpression',
	'timezone',
];
const RETENTION_FIELDS: readonly (keyof BackupFormValues)[] = [
	'keepLatestCount',
	'maximumAgeDays',
	'maximumTotalSizeGiB',
	'missingAlertDays',
];
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { BackupKind } from '#lib/api/backups.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FieldGrid from '#lib/components/form/field-grid.svelte';
import { FormStep } from '#lib/components/form/form-step.svelte.ts';
import { submitMutation } from '#lib/components/form/submit.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { ModalSteps } from '#lib/components/ui/modal/modal-steps.svelte.ts';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import { backupFormSchema } from '#lib/features/backups/lib/backup-form.ts';
import { TIME_ZONE_OPTIONS } from '#lib/utils/cron.ts';
import DatabaseConnectionField from './database-connection-field.svelte';

let {
	kind,
	editing,
	values,
	destinations,
	volumes = [],
	composeId = null,
	turnOffRequired = false,
	onSave,
}: BackupModalProps = $props();

const modal = useModal();
const steps = new ModalSteps<BackupStep>(BackupStep.Source);
const formStep = new FormStep(
	() => steps.current,
	(active, field) => active !== BackupStep.Source || SOURCE_FIELDS.has(field)
);
const form = createAppForm(() => ({
	defaultValues: values,
	canSubmitWhenInvalid: true,
	validationLogic: revalidateLogic(),
	validators: { onDynamic: formStep.validator(backupFormSchema(kind)) },
	onSubmit: async ({ value }) => {
		if (steps.current === BackupStep.Source) {
			steps.go(BackupStep.Schedule);
			return;
		}
		if (await submitMutation(() => onSave(value))) modal.settle();
	},
}));
const timeZone = form.useSelector((state) => state.values.timezone);
const pristine = form.useSelector((state) => state.isDefaultValue);
const submitting = form.useSelector((state) => state.isSubmitting);
const saveLabel = $derived(editing ? 'Update backup' : 'Create backup');
const title = $derived.by(() => {
	if (steps.current === BackupStep.Retention) return RETENTION_TITLE;
	if (steps.current === BackupStep.Schedule) return SCHEDULE_TITLE;
	return editing ? 'Update backup' : 'Add backup';
});

modal.guard({
	pending: () => submitting.current,
	dirty: () => !pristine.current,
});

function hasErrors(fields: readonly (keyof BackupFormValues)[]): boolean {
	return fields.some(
		(field) => (form.getFieldMeta(field)?.errors.length ?? 0) > 0
	);
}

async function submit(
	event: SubmitEvent & { currentTarget: HTMLFormElement }
): Promise<void> {
	await formStep.submitHandler(form)(event);
	if (steps.current === BackupStep.Schedule) {
		if (!hasErrors(SCHEDULE_FIELDS) && hasErrors(RETENTION_FIELDS)) {
			steps.go(BackupStep.Retention);
		}
	} else if (
		steps.current === BackupStep.Retention &&
		!hasErrors(RETENTION_FIELDS) &&
		hasErrors(SCHEDULE_FIELDS)
	) {
		steps.back();
	}
}
</script>

<ModalHeader back={steps.canGoBack ? steps.back : undefined}>
	{title}
</ModalHeader>
<form class="contents" onsubmit={submit}>
	<form.AppForm>
		<ModalBody>
			<ModalViewport key={steps.current} direction={steps.direction}>
				{#if steps.current === BackupStep.Source}
					<p class="text-pretty text-(--text-muted) text-sm">
						{DESCRIPTION[kind]}
					</p>
					{#if composeId}
						<form.AppField name="connection">
							{#snippet children()}
								<DatabaseConnectionField
									{composeId}
									onDatabaseChange={(name) =>
										form.setFieldValue('source', name)}
								/>
							{/snippet}
						</form.AppField>
					{/if}
					<FieldGrid>
						{#if kind === BackupKind.Database}
							<form.AppField name="source">
								{#snippet children(field)}
									<field.TextField
										label="Database"
										placeholder="app"
										monospace
									/>
								{/snippet}
							</form.AppField>
							<form.AppField name="name">
								{#snippet children(field)}
									<field.TextField
										label="Name"
										placeholder="nightly"
										hint="Optional. Added to the file names."
									/>
								{/snippet}
							</form.AppField>
						{:else}
							<form.AppField name="name">
								{#snippet children(field)}
									<field.TextField label="Name" placeholder="Nightly uploads" />
								{/snippet}
							</form.AppField>
							<form.AppField name="source">
								{#snippet children(field)}
									<field.SelectField
										label="Volume"
										placeholder="Choose a volume"
										options={volumes}
									/>
								{/snippet}
							</form.AppField>
						{/if}
						<form.AppField name="destinationId">
							{#snippet children(field)}
								<field.SelectField
									label="Destination"
									placeholder="Choose a destination"
									options={destinations}
								/>
							{/snippet}
						</form.AppField>
						<form.AppField name="prefix">
							{#snippet children(field)}
								<field.TextField
									label="Folder"
									monospace
									hint="Folder in the bucket. Use / for the top level."
								/>
							{/snippet}
						</form.AppField>
					</FieldGrid>
				{:else if steps.current === BackupStep.Schedule}
					<FieldGrid>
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
					</FieldGrid>
					{#if kind === BackupKind.Volume}
						<form.AppField name="turnOff">
							{#snippet children(field)}
								<field.SwitchField
									label="Stop the service during the backup"
									description={turnOffRequired
										? 'Required for databases, so the files on disk are complete.'
										: 'Keeps the files consistent. The service is offline while they are copied.'}
									disabled={turnOffRequired}
								/>
							{/snippet}
						</form.AppField>
					{/if}
					<form.AppField name="enabled">
						{#snippet children(field)}
							<field.SwitchField
								label="Run on schedule"
								description="When off, the backup only runs when you start it."
							/>
						{/snippet}
					</form.AppField>
				{:else}
					<FieldGrid>
						<form.AppField name="keepLatestCount">
							{#snippet children(field)}
								<field.TextField
									label="Files to keep"
									inputmode="numeric"
									placeholder={UNLIMITED_PLACEHOLDER}
								/>
							{/snippet}
						</form.AppField>
						<form.AppField name="maximumAgeDays">
							{#snippet children(field)}
								<field.TextField
									label="Delete after (days)"
									inputmode="numeric"
									placeholder={UNLIMITED_PLACEHOLDER}
								/>
							{/snippet}
						</form.AppField>
						<form.AppField name="maximumTotalSizeGiB">
							{#snippet children(field)}
								<field.TextField
									label="Space limit (GiB)"
									inputmode="numeric"
									placeholder={UNLIMITED_PLACEHOLDER}
									hint="The newest file always stays."
								/>
							{/snippet}
						</form.AppField>
						<form.AppField name="missingAlertDays">
							{#snippet children(field)}
								<field.TextField
									label="Alert when missing (days)"
									inputmode="numeric"
									placeholder="No alert"
									hint="Notify after this many days without a successful backup."
								/>
							{/snippet}
						</form.AppField>
					</FieldGrid>
				{/if}
			</ModalViewport>
		</ModalBody>
		{#if steps.current === BackupStep.Source}
			<ModalFooter>
				{#snippet primary()}
					<form.SubmitButton>Next</form.SubmitButton>
				{/snippet}
			</ModalFooter>
		{:else if steps.current === BackupStep.Schedule}
			<ModalFooter>
				{#snippet leading()}
					<Chip
						variant="secondary"
						size="compact"
						disabled={submitting.current}
						onclick={() => steps.go(BackupStep.Retention)}
					>
						{RETENTION_TITLE}
					</Chip>
				{/snippet}
				{#snippet secondary()}
					<Chip
						variant="secondary"
						disabled={submitting.current}
						onclick={steps.back}
						>Back</Chip
					>
				{/snippet}
				{#snippet primary()}
					<form.SubmitButton>{saveLabel}</form.SubmitButton>
				{/snippet}
			</ModalFooter>
		{:else}
			<ModalFooter>
				{#snippet secondary()}
					<Chip
						variant="secondary"
						disabled={submitting.current}
						onclick={steps.back}
						>Back</Chip
					>
				{/snippet}
				{#snippet primary()}
					<form.SubmitButton>{saveLabel}</form.SubmitButton>
				{/snippet}
			</ModalFooter>
		{/if}
	</form.AppForm>
</form>
