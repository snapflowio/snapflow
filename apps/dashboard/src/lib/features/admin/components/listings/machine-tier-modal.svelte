<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type {
	AdminListing,
	MachineTier,
	UpdateAdminMachineTier,
} from '@snapflow/api-client';
import {
	MACHINE_TIER_LABELS,
	MACHINE_TIER_ORDER,
} from '#lib/features/listings/lib/listing-format.ts';

const NO_CAP = 'none';
const CAP_OPTIONS = [
	{ label: 'No cap', value: NO_CAP },
	...MACHINE_TIER_ORDER.map((tier) => ({
		label: MACHINE_TIER_LABELS[tier],
		value: tier,
	})),
];

function tierCapValue(value: string): MachineTier | null {
	return MACHINE_TIER_ORDER.find((tier) => tier === value) ?? null;
}

interface MachineTierModalProps {
	listing: AdminListing;
	onSave: (change: UpdateAdminMachineTier) => Promise<unknown>;
}
</script>

<script lang="ts">
import { TIER_REASON_MAXIMUM_LENGTH } from '@snapflow/schemas/machine/constants/machine-review.constants';
import { untrack } from 'svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import Label from '#lib/components/ui/label.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import Switch from '#lib/components/ui/switch.svelte';

let { listing, onSave }: MachineTierModalProps = $props();

const modal = useModal();
const fieldId = $props.id();
const capId = `${fieldId}-cap`;
const capHintId = `${fieldId}-cap-hint`;
const approvedId = `${fieldId}-approved`;
const approvedHintId = `${fieldId}-approved-hint`;
const reasonId = `${fieldId}-reason`;
const initialCap = untrack(() => listing.adminTierCap ?? NO_CAP);
const initialApproved = untrack(() => Boolean(listing.datacenterApprovedAt));
let cap = $state<string>(initialCap);
let datacenterApproved = $state(initialApproved);
let reason = $state('');
const disabled = $derived(!reason.trim());

modal.guard({
	dirty: () =>
		cap !== initialCap ||
		datacenterApproved !== initialApproved ||
		reason.trim().length > 0,
});

async function submit(): Promise<void> {
	if (disabled) return;
	const saved = await modal.run(async () => {
		await onSave({
			tierCap: tierCapValue(cap),
			datacenterApproved,
			reason: reason.trim(),
		});
		return true;
	}, null);
	if (saved) modal.settle();
}
</script>

<ModalHeader>Edit tier</ModalHeader>
<ModalBody>
	<ModalField
		label="Tier cap"
		for={capId}
		hintId={capHintId}
		hint="The machine never holds a tier above its cap."
	>
		<ChipDropdown
			id={capId}
			aria-label="Tier cap"
			aria-describedby={capHintId}
			fullWidth
			align="start"
			options={CAP_OPTIONS}
			disabled={modal.pending}
			bind:value={cap}
		/>
	</ModalField>
	<div class="flex items-center justify-between gap-4">
		<div class="flex min-w-0 flex-col gap-1">
			<Label for={approvedId}>Approved for the Datacenter tier</Label>
			<p id={approvedHintId} class="text-(--text-muted) text-sm">
				Datacenter tier also requires the Verified criteria.
			</p>
		</div>
		<Switch
			id={approvedId}
			aria-describedby={approvedHintId}
			disabled={modal.pending}
			bind:checked={datacenterApproved}
		/>
	</div>
	<ModalField label="Reason" for={reasonId} required>
		<ChipInput
			id={reasonId}
			aria-required="true"
			placeholder="Recorded in the audit log"
			maxlength={TIER_REASON_MAXIMUM_LENGTH}
			disabled={modal.pending}
			bind:value={reason}
		/>
	</ModalField>
</ModalBody>
<ModalFooter>
	{#snippet primary()}
		<Chip
			variant="primary"
			loading={modal.pending}
			{disabled}
			onclick={() => void submit()}
		>
			Save
		</Chip>
	{/snippet}
</ModalFooter>
