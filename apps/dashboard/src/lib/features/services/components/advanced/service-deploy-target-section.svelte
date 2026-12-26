<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Service } from '@snapflow/api-client';
import type { SaveServiceSettings } from '#lib/features/services/lib/service-settings.ts';

interface ServiceDeployTargetSectionProps {
	service: Service;
	canWrite: boolean;
	onSave: SaveServiceSettings;
}
</script>

<script lang="ts">
import { DeployTarget } from '@snapflow/api-client';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FormCard from '#lib/components/form/form-card.svelte';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import ChipRadioCards from '#lib/components/ui/chip/chip-radio-cards.svelte';
import {
	deployTargetChange,
	deployTargetFormSchema,
	deployTargetValues,
	TARGET_CARDS,
} from '#lib/features/services/lib/forms/deploy-target-form.ts';
import { appliesNote } from '#lib/features/services/lib/service-settings.ts';
import MachineField from '#lib/features/workloads/components/placement/machine-field.svelte';
import PlacementPreferenceFields from '#lib/features/workloads/components/placement/placement-preference-fields.svelte';

let { service, canWrite, onSave }: ServiceDeployTargetSectionProps = $props();

const form = createAppForm(() => ({
	defaultValues: deployTargetValues(service),
	validationLogic: revalidateLogic(),
	validators: { onDynamic: deployTargetFormSchema },
	onSubmit: async ({ value, formApi }) => {
		const saved = await submitMutation(() => onSave(deployTargetChange(value)));
		if (saved) formApi.reset(value);
	},
}));
const values = form.useSelector((state) => state.values);
</script>

<form.AppForm>
	<FormCard
		title="Deploy target"
		description="Choose which machine runs this service."
		footerNote={appliesNote(service.kind)}
		canSave={canWrite}
		onsubmit={formSubmitHandler(form)}
	>
		<SettingsRows>
			<form.AppField name="target">
				{#snippet children(field)}
					<SettingsRow label="Run on" layout="stacked">
						<ChipRadioCards
							label="Run on"
							options={TARGET_CARDS}
							disabled={!canWrite}
							value={field.state.value}
							onValueChange={field.handleChange}
						/>
					</SettingsRow>
				{/snippet}
			</form.AppField>
			{#if values.current.target === DeployTarget.Machine}
				<form.AppField name="machineId">
					{#snippet children()}
						<MachineField
							hint="The next deployment moves the service there with its data. A service with data is offline while the data is copied."
						/>
					{/snippet}
				</form.AppField>
			{/if}
		</SettingsRows>
		{#if values.current.target === DeployTarget.Auto}
			<SettingsRows title="Preferences">
				<PlacementPreferenceFields
					interruptibleDescription="Runs on idle capacity at a lower price. It can be stopped when someone needs the machine."
				>
					{#snippet field(name, control)}
						<form.AppField {name}>
							{#snippet children()}
								{@render control()}
							{/snippet}
						</form.AppField>
					{/snippet}
				</PlacementPreferenceFields>
			</SettingsRows>
		{/if}
	</FormCard>
</form.AppForm>
