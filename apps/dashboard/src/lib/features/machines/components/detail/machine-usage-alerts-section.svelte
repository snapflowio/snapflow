<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { MACHINE_THRESHOLD_PERCENT } from '@snapflow/schemas/machine/constants/machine-threshold.constants';
import SectionCard from '#lib/components/detail/section-card.svelte';
import QueryView from '#lib/components/feedback/query-view.svelte';
import { FIELD_WIDTH_CLASS } from '#lib/components/form/field-layout.ts';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ChipInputSuffix from '#lib/components/ui/chip/chip-input-suffix.svelte';
import { USAGE_ALERT_FIELDS } from '#lib/features/machines/lib/detail/usage-alerts.ts';
import type { MachineUsageAlertsEditor } from '#lib/features/machines/state/machine-usage-alerts.svelte.ts';

interface MachineUsageAlertsSectionProps {
	editor: MachineUsageAlertsEditor;
	disabled: boolean;
}

let { editor, disabled }: MachineUsageAlertsSectionProps = $props();
</script>

{#snippet percentSuffix()}
	<ChipInputSuffix>%</ChipInputSuffix>
{/snippet}

<SectionCard
	title="Usage alerts"
	description="Notifies your notification channels when usage stays at or above a limit. Empty turns that alert off."
>
	<QueryView
		query={editor.query}
		variant="inline"
		errorMessage="Couldn't load the usage alerts"
	>
		{#snippet children()}
			{#if editor.draft}
				{const draft = $derived(editor.draft)}
				{#each USAGE_ALERT_FIELDS as { key, label } (key)}
					<SettingsRow {label} error={editor.errors[key]}>
						{#snippet control(id, describedBy)}
							<ChipInput
								class={FIELD_WIDTH_CLASS.medium}
								{id}
								aria-describedby={describedBy}
								inputmode="numeric"
								placeholder={`Off, ${MACHINE_THRESHOLD_PERCENT.DEFAULT} suggested`}
								bind:value={
									() => draft[key],
									(value) => editor.edit(key, value)
								}
								error={Boolean(editor.errors[key])}
								aria-invalid={editor.errors[key] ? true : undefined}
								endAdornment={percentSuffix}
								{disabled}
							/>
						{/snippet}
					</SettingsRow>
				{/each}
			{/if}
		{/snippet}
	</QueryView>
</SectionCard>
