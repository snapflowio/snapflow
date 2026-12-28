<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { GpuCardAction, type MachineGpuCard } from '@snapflow/api-client';
import { createMutation } from '@tanstack/svelte-query';
import {
	controlMachineGpuCardMutationOptions,
	setMachineHostSettingsMutationOptions,
} from '#lib/api/machines/machines.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import Notice from '#lib/components/ui/notice.svelte';
import Switch from '#lib/components/ui/switch.svelte';
import {
	gpuCardActionLabel,
	gpuCardActions,
	gpuCardDescription,
	gpuCardNote,
	gpuCardStatus,
	gpuCardTitle,
	gpuOfferNotice,
	rentGpuCopy,
	stopGpuNowCopy,
} from '#lib/features/machines/lib/detail/gpu-cards.ts';
import { getMachineDetail } from '#lib/features/machines/state/machine-detail.svelte.ts';

const detail = getMachineDetail();
const machine = $derived(detail.machine);
const settings = $derived(machine.hostSettings);
const problem = $derived(gpuOfferNotice(machine));
const control = createMutation(() =>
	controlMachineGpuCardMutationOptions(machine.id)
);
const saveSettings = createMutation(() =>
	setMachineHostSettingsMutationOptions(machine.id)
);
const drawsScreen = $derived(machine.gpuCards.some((card) => card.drawsScreen));
const disabledReason = $derived(
	detail.canWrite ? undefined : 'Ask a member who manages machines'
);
const pending = $derived(control.isPending || saveSettings.isPending);

function setRentGpu(rentGpu: boolean): void {
	if (pending) return;
	if (!rentGpu) {
		saveSettings.mutate({ ...settings, rentGpu });
		return;
	}
	void confirm({
		...rentGpuCopy(machine.gpuCards),
		action: () => saveSettings.mutateAsync({ ...settings, rentGpu }),
	});
}

function setOnlyWhenIdle(rentGpuOnlyWhenIdle: boolean): void {
	if (pending) return;
	saveSettings.mutate({ ...settings, rentGpuOnlyWhenIdle });
}

function run(card: MachineGpuCard, action: GpuCardAction): void {
	const change = { cardId: card.id, action };
	if (action !== GpuCardAction.StopNow) {
		control.mutate(change);
		return;
	}
	void confirm({
		...stopGpuNowCopy(card),
		tone: ConfirmTone.Danger,
		action: () => control.mutateAsync(change),
	});
}
</script>

<SectionCard title="GPUs" body="flush">
	{#if problem}
		<div class="p-4 pb-0"><Notice tone="warning" title={problem} /></div>
	{/if}
	<SettingsRows>
		<SettingsRow
			label="Rent my GPU"
			description="While this is on, the machine takes only GPU work from customers. Turning it off lets running work finish first."
			layout="toggle"
			{disabledReason}
		>
			{#snippet control(id, describedBy)}
				<Switch
					{id}
					aria-describedby={describedBy}
					bind:checked={() => settings.rentGpu, setRentGpu}
					disabled={!detail.canWrite}
				/>
			{/snippet}
		</SettingsRow>
		{#if drawsScreen}
			<SettingsRow
				label="Only while the PC is idle"
				description="The card that draws your screen is rented once nobody has used the PC for 10 minutes. When you return, its work is stopped."
				layout="toggle"
				{disabledReason}
			>
				{#snippet control(id, describedBy)}
					<Switch
						{id}
						aria-describedby={describedBy}
						bind:checked={() => settings.rentGpuOnlyWhenIdle, setOnlyWhenIdle}
						disabled={!detail.canWrite}
					/>
				{/snippet}
			</SettingsRow>
		{/if}
		{#each machine.gpuCards as card (card.id)}
			{const status = $derived(gpuCardStatus(card, machine))}
			<SettingsRow
				label={gpuCardTitle(card)}
				description={gpuCardDescription(card)}
				info={gpuCardNote(card)}
			>
				<Badge size="sm" variant={status.variant} tooltip={card.reason}>
					{status.label}
				</Badge>
				{#if detail.canWrite}
					{#each gpuCardActions(card, settings.rentGpu) as action (action)}
						<Chip
							variant="secondary"
							size="compact"
							disabled={pending}
							aria-label={`${gpuCardActionLabel(action, card)}, ${gpuCardTitle(card)}`}
							onclick={() => run(card, action)}
						>
							{gpuCardActionLabel(action, card)}
						</Chip>
					{/each}
				{/if}
			</SettingsRow>
		{/each}
	</SettingsRows>
</SectionCard>
