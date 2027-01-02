<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ApiErrorCode, StartSandbox } from '@snapflow/api-client';
import type { PlacementError } from '#lib/features/sandboxes/lib/placement-errors.ts';

interface SandboxStartChoiceModalProps {
	failure: Extract<
		PlacementError,
		{ kind: typeof ApiErrorCode.MachineUnavailable }
	>;
	onChoose: (body: StartSandbox) => Promise<unknown>;
}

const START_FAILURE = 'Failed to start the sandbox';
</script>

<script lang="ts">
import {
	WhenMachineUnavailable as Choice,
	MachineUnavailableReason,
} from '@snapflow/api-client';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import Switch from '#lib/components/ui/switch.svelte';
import { ALLOW_CONTAINER_ISOLATION_LABEL } from '#lib/features/listings/lib/listing-format.ts';
import { placementErrorAttention } from '#lib/features/sandboxes/lib/sandbox-attention.ts';
import ContainerIsolationDescription from '#lib/features/workloads/components/placement/container-isolation-description.svelte';
import SandboxAttentionNotice from './sandbox-attention-notice.svelte';

let { failure, onChoose }: SandboxStartChoiceModalProps = $props();

const modal = useModal();
let chosen = $state<Choice | null>(null);
let allowContainerIsolation = $state(false);
const refusesIsolation = $derived(
	failure.reason === MachineUnavailableReason.IsolationNotAllowed
);

async function choose(choice: Choice): Promise<void> {
	chosen = choice;
	let started = false;
	await modal.run(async () => {
		await onChoose({
			whenMachineUnavailable: choice,
			allowContainerIsolation:
				choice === Choice.Move ? allowContainerIsolation : undefined,
		});
		started = true;
	}, START_FAILURE);
	if (started) modal.settle();
}
</script>

{#snippet isolationDescription()}
	<ContainerIsolationDescription />
{/snippet}

{#snippet waitButton()}
	<Chip
		variant="secondary"
		loading={modal.pending && chosen === Choice.Wait}
		disabled={modal.pending}
		onclick={() => void choose(Choice.Wait)}
	>
		Wait
	</Chip>
{/snippet}

<ModalHeader>Pinned machine unavailable</ModalHeader>
<ModalBody>
	<SandboxAttentionNotice attention={placementErrorAttention(failure)} />
	<p class="text-(--text-muted) text-sm">
		{#if refusesIsolation}
			This machine now runs workloads in gVisor containers, not in virtual
			machines. To accept that, move the sandbox to this same machine on its
			Placement page, or move it to another machine now.
		{:else}
			Wait for this machine, or move the sandbox.
		{/if}
		Moving to another machine restores its backup on the best matching machine
		nearby, at that machine’s current price.
	</p>
	<SettingsRow
		label={ALLOW_CONTAINER_ISOLATION_LABEL}
		description={isolationDescription}
		layout="toggle"
	>
		{#snippet control(id, describedBy)}
			<Switch
				{id}
				aria-describedby={describedBy}
				disabled={modal.pending}
				bind:checked={allowContainerIsolation}
			/>
		{/snippet}
	</SettingsRow>
</ModalBody>
<ModalFooter secondary={refusesIsolation ? undefined : waitButton}>
	{#snippet primary()}
		<Chip
			variant="primary"
			loading={modal.pending && chosen === Choice.Move}
			disabled={modal.pending}
			onclick={() => void choose(Choice.Move)}
		>
			Move and start
		</Chip>
	{/snippet}
</ModalFooter>
