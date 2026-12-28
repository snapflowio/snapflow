<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { MachineFull } from '@snapflow/api-client';

const NO_REVOCATION = 'No revocation is open for this machine.';
const NEVER_CHECKED = 'Never';
const NOT_NEEDED = 'Not needed';
const NOT_ORDERED = 'Not ordered';
const ERASE_PENDING_TITLE = 'Erase ordered, machine has not confirmed';
const ERASE_PENDING_ONLINE =
	'The machine is told at its next check-in and erases before anything else starts. Clearing the sanctions case before then withdraws the order. This entry stays until the machine reports that it erased.';
const ERASE_PENDING_OFFLINE =
	'The machine is offline, so nothing was erased yet and its data is still on its disks. The order stands while a sanctions case of the organization is confirmed and runs first when the machine connects again. The machine cannot be removed or enrolled again under this name before that.';
const PROGRESS_INFO =
	'A workload moved off or a volume got its final backup. The time also moves while the machine is offline, because the stall clock only runs for a connected machine.';
const ESCALATED_INFO =
	'When the evacuation stalled, or its hard cap came close, and Snapflow stopped every workload left on the machine to save its data.';

interface MachineRevocationDetailsProps {
	machine: MachineFull;
}
</script>

<script lang="ts">
import PanelSection from '#lib/components/detail/panel-section.svelte';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import { formatRelativeTime } from '#lib/components/resource/table/time-cell.ts';
import Badge from '#lib/components/ui/badge.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import {
	gpuCardDescription,
	gpuCardNote,
	gpuCardStatus,
	gpuCardTitle,
	gpuOfferNotice,
} from '#lib/features/machines/lib/detail/gpu-cards.ts';
import { machineOnline } from '#lib/features/machines/lib/detail/machine-attention.ts';
import {
	eraseUnconfirmed,
	MACHINE_REVOCATION_BADGE_STATE,
	MACHINE_REVOCATION_STATE_INFO,
	MACHINE_REVOCATION_STATE_LABEL,
} from '#lib/features/machines/lib/machine-revocation.ts';
import { formatCount, formatDateTime } from '#lib/utils/format.ts';
import { sentenceCase } from '#lib/utils/text.ts';

let { machine }: MachineRevocationDetailsProps = $props();

const revocation = $derived(machine.revocation);
const online = $derived(machineOnline(machine));
const gpuNotice = $derived(gpuOfferNotice(machine));
</script>

<div class="flex flex-col">
	<PanelSection title="Machine">
		<KeyValueList framed={false}>
			<KeyValueRow label="Name" value={machine.name} />
			<KeyValueRow label="Status">
				<ResourceStateBadge
					state={machine.state}
					errorReason={machine.readinessReason}
				/>
			</KeyValueRow>
			<KeyValueRow
				label="Last seen"
				value={machine.lastChecked ? formatDateTime(machine.lastChecked) : null}
				empty={NEVER_CHECKED}
			/>
			{#if machine.staffPauseReason}
				<KeyValueRow label="Paused because" value={machine.staffPauseReason} />
			{/if}
		</KeyValueList>
	</PanelSection>
	{#if machine.gpuCards.length > 0}
		<PanelSection title="GPUs">
			{#if gpuNotice}
				<Notice tone="warning" title={gpuNotice} />
			{/if}
			<KeyValueList framed={false}>
				{#each machine.gpuCards as card (card.id)}
					{@const status = gpuCardStatus(card, machine)}
					<KeyValueRow label={gpuCardTitle(card)} info={gpuCardNote(card)}>
						<span class="text-(--text-muted)">{gpuCardDescription(card)}</span>
						<Badge variant={status.variant}>{status.label}</Badge>
					</KeyValueRow>
				{/each}
			</KeyValueList>
		</PanelSection>
	{/if}
	<PanelSection title="Revocation">
		{#if revocation}
			{#if eraseUnconfirmed(revocation)}
				<Notice
					tone={online ? 'warning' : 'error'}
					title={ERASE_PENDING_TITLE}
					description={online ? ERASE_PENDING_ONLINE : ERASE_PENDING_OFFLINE}
				/>
			{/if}
			<KeyValueList framed={false}>
				<KeyValueRow
					label="State"
					info={MACHINE_REVOCATION_STATE_INFO[revocation.state]}
				>
					<ResourceStateBadge
						state={MACHINE_REVOCATION_BADGE_STATE[revocation.state]}
						label={MACHINE_REVOCATION_STATE_LABEL[revocation.state]}
					/>
				</KeyValueRow>
				<KeyValueRow label="Reason" value={sentenceCase(revocation.reason)} />
				<KeyValueRow
					label="Started"
					value={formatDateTime(revocation.startedAt)}
				/>
				<KeyValueRow
					label="Workloads left"
					value={formatCount(revocation.remainingWorkloads)}
				/>
				<KeyValueRow
					label="Volumes without final backup"
					value={formatCount(revocation.remainingVolumes)}
				/>
				<KeyValueRow
					label="Last progress"
					info={PROGRESS_INFO}
					value={`${formatRelativeTime(revocation.progressAt)} · ${formatDateTime(revocation.progressAt)}`}
				/>
				<KeyValueRow
					label="Stalled, workloads stopped"
					info={ESCALATED_INFO}
					value={revocation.escalatedAt
						? formatDateTime(revocation.escalatedAt)
						: null}
					empty={NOT_NEEDED}
				/>
				<KeyValueRow
					label="Erase ordered"
					value={revocation.eraseOrderedAt
						? formatDateTime(revocation.eraseOrderedAt)
						: null}
					empty={NOT_ORDERED}
				/>
			</KeyValueList>
		{:else}
			<p class="text-(--text-muted) text-sm">{NO_REVOCATION}</p>
		{/if}
	</PanelSection>
</div>
