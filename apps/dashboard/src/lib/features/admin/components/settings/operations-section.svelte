<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { DrainingMode } from '@snapflow/api-client';

const DRAINING_MODE_LABELS: Record<DrainingMode, string> = {
	[DrainingMode.Migrate]: 'Migrate',
	[DrainingMode.Archive]: 'Archive',
};
const FORCED_SUFFIX = ', forced';
</script>

<script lang="ts">
import type { SetDrainingPolicy, Settings } from '@snapflow/api-client';
import { createMutation, useQueryClient } from '@tanstack/svelte-query';
import {
	setDrainingPolicyMutationOptions,
	setMaintenanceModeMutationOptions,
} from '#lib/api/admin/platform-settings.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import Switch from '#lib/components/ui/switch.svelte';
import DrainingPolicyModal from './draining-policy-modal.svelte';

interface OperationsSectionProps {
	settings: Settings;
}

let { settings }: OperationsSectionProps = $props();

const maintenanceId = $props.id();
const queryClient = useQueryClient();
const maintenance = createMutation(() =>
	setMaintenanceModeMutationOptions(queryClient)
);
const draining = createMutation(() =>
	setDrainingPolicyMutationOptions(queryClient)
);
const enabling = $derived(!settings.maintenanceMode);
const drainingPolicy: SetDrainingPolicy = $derived({
	mode: settings.drainingMode,
	force: settings.drainingForce,
});
const drainingLabel = $derived(
	settings.drainingForce
		? `${DRAINING_MODE_LABELS[settings.drainingMode]}${FORCED_SUFFIX}`
		: DRAINING_MODE_LABELS[settings.drainingMode]
);

function confirmMaintenance(): void {
	const enabled = enabling;
	void confirm({
		title: enabled ? 'Enable maintenance mode' : 'Disable maintenance mode',
		text: enabled
			? [
					'Enabling maintenance mode ',
					{
						text: 'answers every non-admin user and SDK client with 503 until it is turned off.',
						error: true,
					},
				]
			: 'Users and SDK clients regain access to the API immediately.',
		confirmLabel: enabled ? 'Enable' : 'Disable',
		tone: enabled ? ConfirmTone.Danger : ConfirmTone.Default,
		action: () => maintenance.mutateAsync({ body: { enabled } }),
	});
}

function editDraining(): void {
	void modals.open(DrainingPolicyModal, {
		current: drainingPolicy,
		onSave: (policy: SetDrainingPolicy) =>
			draining.mutateAsync({ body: policy }),
	});
}
</script>

<SectionCard
	title="Operations"
	description="Applies immediately and is not versioned with the other settings."
>
	<SettingsRow
		layout="inline"
		label="Maintenance mode"
		description="While on, the API answers every non-admin request with 503."
		for={maintenanceId}
	>
		{#snippet control(controlId, describedBy)}
			<Switch
				id={controlId}
				aria-describedby={describedBy}
				disabled={maintenance.isPending}
				bind:checked={() => settings.maintenanceMode, confirmMaintenance}
			/>
		{/snippet}
	</SettingsRow>
	<SettingsRow
		layout="inline"
		label="Machine draining"
		description="How draining machines move their sandboxes."
	>
		<div class="flex items-center gap-3">
			<span class="text-(--text-muted) text-sm">{drainingLabel}</span>
			<Chip
				variant="secondary"
				size="compact"
				aria-label="Change machine draining"
				onclick={editDraining}
			>
				Change
			</Chip>
		</div>
	</SettingsRow>
</SectionCard>
