<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { MachineListingState } from '#lib/features/machines/state/machine-listing.svelte.ts';

const PUBLISH_FAILED = 'Could not list the machine';
const TERMS_REQUIRED = 'Accept the host terms first';

interface ListMachineModalProps {
	listing: MachineListingState;
	machineName: string;
}
</script>

<script lang="ts">
import { getWebsiteLinks } from '#lib/api/public-config.ts';
import LabeledCheckbox from '#lib/components/ui/checkbox/labeled-checkbox.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import Money from '#lib/components/ui/money.svelte';

let { listing, machineName }: ListMachineModalProps = $props();

const modal = useModal();
const { hostTermsHref } = getWebsiteLinks();
let termsChecked = $state(false);
const ready = $derived(!listing.needsTerms || termsChecked);

async function submit(): Promise<void> {
	if (!ready) return;
	let published = false;
	await modal.run(async () => {
		await listing.publish();
		published = true;
	}, PUBLISH_FAILED);
	if (published) modal.settle();
}
</script>

<ModalHeader>List this machine?</ModalHeader>
<ModalBody>
	<p class="text-(--text-muted) text-sm">
		{`Customers can run sandboxes and services on ${machineName}, and Snapflow pays you your rates for them.`}
	</p>
	{#if listing.host?.currentPriceCard}
		<p class="flex items-center justify-between gap-3 text-sm">
			<span class="text-(--text-muted)">Whole machine</span>
			<Money
				microUsd={listing.host.currentPriceCard.machineHourMicroUsd}
				precise
				unit="/h"
			/>
		</p>
	{/if}
	{#if listing.needsTerms}
		<LabeledCheckbox bind:checked={termsChecked}>
			I accept the
			<a
				class="relative z-10 underline underline-offset-4 hover-hover:text-(--text-primary)"
				href={hostTermsHref}
				target="_blank"
				rel="noopener noreferrer"
				>host terms</a
			>
		</LabeledCheckbox>
	{/if}
</ModalBody>
<ModalFooter>
	{#snippet primary()}
		<Chip
			variant="primary"
			loading={modal.pending}
			disabledReason={ready ? undefined : TERMS_REQUIRED}
			onclick={() => void submit()}
		>
			List machine
		</Chip>
	{/snippet}
</ModalFooter>
