<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { OrganizationSettings } from '@snapflow/api-client';
import { ARCHIVE_AFTER_STOPPED_DAYS } from '@snapflow/schemas/settings/constants/settings.constants';
import type { OrganizationDefaultsValues } from '#lib/api/organizations/settings.ts';
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';
import { pluralize } from '#lib/utils/text.ts';

const READ_ONLY_REASON = 'Needs the Admin or Owner role';

const ARCHIVE_AFTER_OPTIONS: ChipOption<string>[] = Array.from(
	{ length: ARCHIVE_AFTER_STOPPED_DAYS.MAXIMUM + 1 },
	(_, days) => ({
		label: days === 0 ? 'Immediately' : pluralize(days, 'day'),
		value: String(days),
	})
);

export function defaultsFromSettings(
	settings: OrganizationSettings
): OrganizationDefaultsValues {
	return {
		archiveAfterStoppedDays: settings.archiveAfterStoppedDays,
		telemetryEnabled: settings.telemetryEnabled,
		sandboxLimitedNetworkEgress: settings.sandboxLimitedNetworkEgress,
	};
}

interface OrganizationDefaultsFormProps {
	canManage: boolean;
	onSave: (patch: Partial<OrganizationDefaultsValues>) => Promise<unknown>;
	saving: boolean;
	settings: OrganizationSettings;
}
</script>

<script lang="ts">
import SectionCard from '#lib/components/detail/section-card.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import Switch from '#lib/components/ui/switch.svelte';

let { canManage, onSave, saving, settings }: OrganizationDefaultsFormProps =
	$props();

const initial = $derived(defaultsFromSettings(settings));
let values = $derived(initial);
const disabledReason = $derived(canManage ? undefined : READ_ONLY_REASON);

function update(patch: Partial<OrganizationDefaultsValues>): void {
	if (saving) return;
	const previous = values;
	const next = { ...values, ...patch };
	values = next;
	onSave(patch).catch(() => {
		values = previous;
	});
}
</script>

<SectionCard title="Sandboxes">
	<SettingsRow
		layout="split"
		label="Archive stopped sandboxes after"
		description="Stopped sandboxes move from their machine to Snapflow storage after this long."
		{disabledReason}
	>
		{#snippet control(id, describedBy)}
			<ChipDropdown
				{id}
				aria-describedby={describedBy}
				fullWidth
				align="end"
				aria-label="Archive stopped sandboxes after"
				disabled={!canManage}
				options={ARCHIVE_AFTER_OPTIONS}
				bind:value={
					() => String(values.archiveAfterStoppedDays),
					(days) => {
	if (days !== undefined) update({ archiveAfterStoppedDays: Number(days) });
}
				}
			/>
		{/snippet}
	</SettingsRow>
	<SettingsRow
		label="Limited network egress"
		description="New sandboxes start with limited outbound network access."
		{disabledReason}
	>
		{#snippet control(id, describedBy)}
			<Switch
				{id}
				aria-describedby={describedBy}
				bind:checked={
					() => values.sandboxLimitedNetworkEgress,
					(sandboxLimitedNetworkEgress) => update({ sandboxLimitedNetworkEgress })
				}
				disabled={!canManage}
			/>
		{/snippet}
	</SettingsRow>
</SectionCard>

<SectionCard title="Privacy">
	<SettingsRow
		label="Telemetry"
		description="Share anonymous product usage data to help improve Snapflow."
		{disabledReason}
	>
		{#snippet control(id, describedBy)}
			<Switch
				{id}
				aria-describedby={describedBy}
				bind:checked={
					() => values.telemetryEnabled,
					(telemetryEnabled) => update({ telemetryEnabled })
				}
				disabled={!canManage}
			/>
		{/snippet}
	</SettingsRow>
</SectionCard>
