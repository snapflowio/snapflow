<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import SectionCard from '#lib/components/detail/section-card.svelte';
import { FIELD_WIDTH_CLASS } from '#lib/components/form/field-layout.ts';
import {
	type HeaderAction,
	saveDiscardActions,
} from '#lib/components/page/header-actions.ts';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import { useUnsavedChanges } from '#lib/components/settings/unsaved-changes.svelte.ts';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ChipInputSuffix from '#lib/components/ui/chip/chip-input-suffix.svelte';
import ChipTimePicker from '#lib/components/ui/chip/chip-time-picker.svelte';
import Switch from '#lib/components/ui/switch.svelte';
import MachinePageFrame from '#lib/features/machines/components/detail/machine-page-frame.svelte';
import MachineUsageAlertsSection from '#lib/features/machines/components/detail/machine-usage-alerts-section.svelte';
import {
	DEFAULT_MAINTENANCE_WINDOW_LABEL,
	DEFAULT_UNPOSTED_LIMIT_AMOUNT,
	DEFAULT_UNPOSTED_LIMIT_LABEL,
	DEFAULT_WINDOW_START_LABEL,
	OFFER_FIELDS,
} from '#lib/features/machines/lib/detail/host-settings.ts';
import { machineLargestGuestMemoryGiB } from '#lib/features/machines/lib/machine-format.ts';
import { MachinePage } from '#lib/features/machines/lib/machine-routes.ts';
import { getMachineDetail } from '#lib/features/machines/state/machine-detail.svelte.ts';
import { MachineHostSettingsEditor } from '#lib/features/machines/state/machine-host-settings.svelte.ts';
import { MachineUsageAlertsEditor } from '#lib/features/machines/state/machine-usage-alerts.svelte.ts';
import { formatCount } from '#lib/utils/format.ts';

const SETTINGS_FORM_ID = 'machine-host-settings';

const detail = getMachineDetail();
const editor = new MachineHostSettingsEditor();
const alerts = new MachineUsageAlertsEditor();
const machine = $derived(detail.machine);
const dirty = $derived(editor.dirty || alerts.dirty);
const saving = $derived(editor.saving || alerts.saving);
const ready = $derived(
	dirty && (!editor.dirty || editor.ready) && alerts.valid
);
const disabled = $derived(!editor.canWrite || saving);
const writeReason = $derived(
	editor.canWrite ? undefined : 'Ask a member who manages machines'
);
const machineCapacity = $derived({
	vcpus: machine.cpu,
	memoryGiB: machineLargestGuestMemoryGiB(machine),
	diskGiB: machine.disk,
});

const pageActions: readonly HeaderAction[] = $derived(
	editor.canWrite
		? saveDiscardActions({
				dirty,
				saving,
				onDiscard: discard,
				form: SETTINGS_FORM_ID,
			}).map((action) =>
				action.id === 'save' ? { ...action, disabled: !ready } : action
			)
		: []
);

function submit(event: SubmitEvent): void {
	event.preventDefault();
	if (!ready || saving) return;
	editor.save();
	alerts.save();
}

function discard(): void {
	editor.discard();
	alerts.discard();
}

useUnsavedChanges(() => ({ dirty, discard }));
</script>

{#snippet minutesSuffix()}
	<ChipInputSuffix>minutes</ChipInputSuffix>
{/snippet}

{#snippet usdcSuffix()}
	<ChipInputSuffix>USDC</ChipInputSuffix>
{/snippet}

<MachinePageFrame page={MachinePage.Settings} actions={pageActions}>
	<form
		id={SETTINGS_FORM_ID}
		class="flex w-full flex-col gap-6"
		onsubmit={submit}
	>
		<SectionCard
			title="Maintenance window"
			description="Updates install inside this daily window."
		>
			<SettingsRow
				label="Custom window"
				description={`Off uses the default, ${DEFAULT_MAINTENANCE_WINDOW_LABEL}.`}
				disabledReason={writeReason}
			>
				{#snippet control(id, describedBy)}
					<Switch
						{id}
						aria-describedby={describedBy}
						bind:checked={
							() => editor.draft.customWindow,
							(customWindow) => editor.edit('customWindow', customWindow)
						}
						{disabled}
					/>
				{/snippet}
			</SettingsRow>
			{#if editor.draft.customWindow}
				<SettingsRow
					label="Starts at (UTC)"
					description="When the daily window opens."
					layout="split"
				>
					{#snippet control(id, describedBy)}
						<ChipTimePicker
							{id}
							aria-describedby={describedBy}
							bind:value={
								() => editor.draft.windowStart,
								(windowStart) => editor.edit('windowStart', windowStart)
							}
							placeholder={DEFAULT_WINDOW_START_LABEL}
							fullWidth
							{disabled}
						/>
					{/snippet}
				</SettingsRow>
				<SettingsRow
					label="Duration"
					description="How long the window stays open."
					error={editor.errors.windowDuration}
				>
					{#snippet control(id, describedBy)}
						<ChipInput
							class={FIELD_WIDTH_CLASS.short}
							{id}
							aria-describedby={describedBy}
							inputmode="numeric"
							bind:value={
								() => editor.draft.windowDuration,
								(windowDuration) => editor.edit('windowDuration', windowDuration)
							}
							error={Boolean(editor.errors.windowDuration)}
							aria-invalid={editor.errors.windowDuration ? true : undefined}
							endAdornment={minutesSuffix}
							{disabled}
						/>
					{/snippet}
				</SettingsRow>
			{/if}
		</SectionCard>

		<SectionCard
			title="Offered capacity"
			description="The most this machine offers to sandboxes and services. Empty offers everything it has, except on Windows, where it offers half the memory."
		>
			{#each OFFER_FIELDS as offer (offer.key)}
				{#snippet unitSuffix()}
					<ChipInputSuffix>{offer.unit}</ChipInputSuffix>
				{/snippet}
				<SettingsRow label={offer.label} error={editor.errors[offer.key]}>
					{#snippet control(id, describedBy)}
						<ChipInput
							class={FIELD_WIDTH_CLASS.short}
							{id}
							aria-describedby={describedBy}
							inputmode="numeric"
							placeholder={`Up to ${formatCount(machineCapacity[offer.key])}`}
							bind:value={
								() => editor.draft[offer.key],
								(value) => editor.edit(offer.key, value)
							}
							error={Boolean(editor.errors[offer.key])}
							aria-invalid={editor.errors[offer.key] ? true : undefined}
							endAdornment={unitSuffix}
							{disabled}
						/>
					{/snippet}
				</SettingsRow>
			{/each}
		</SectionCard>

		<MachineUsageAlertsSection editor={alerts} {disabled} />

		<SectionCard title="Payouts">
			<SettingsRow
				label="Unpaid earnings limit"
				description="The most Snapflow may owe this machine before it pauses work until Snapflow posts its earnings."
				info={`Empty uses the default, ${DEFAULT_UNPOSTED_LIMIT_LABEL}.`}
				error={editor.errors.unpaidLimit}
			>
				{#snippet control(id, describedBy)}
					<ChipInput
						class={FIELD_WIDTH_CLASS.medium}
						{id}
						aria-describedby={describedBy}
						inputmode="decimal"
						placeholder={DEFAULT_UNPOSTED_LIMIT_AMOUNT}
						bind:value={
							() => editor.draft.unpaidLimit,
							(value) => editor.edit('unpaidLimit', value)
						}
						error={Boolean(editor.errors.unpaidLimit)}
						aria-invalid={editor.errors.unpaidLimit ? true : undefined}
						endAdornment={usdcSuffix}
						{disabled}
					/>
				{/snippet}
			</SettingsRow>
		</SectionCard>
	</form>
</MachinePageFrame>
