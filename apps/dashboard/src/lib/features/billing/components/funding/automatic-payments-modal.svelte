<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { AutoSweep, VoucherDelegation } from '@snapflow/api-client';
import type { FundingSource } from '#lib/features/billing/state/funding-source.svelte.ts';

interface AutomaticPaymentsModalProps {
	delegation: () => VoucherDelegation;
	autoSweep: () => AutoSweep;
	source: FundingSource;
}
</script>

<script lang="ts">
import { untrack } from 'svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import {
	SignerStep,
	signerStep,
} from '#lib/features/billing/lib/signer/signer-step.ts';
import { formatDateTime } from '#lib/utils/format.ts';
import AutomaticPaymentsAuthorize from './automatic-payments-authorize.svelte';
import AutomaticPaymentsLimits from './automatic-payments-limits.svelte';

let {
	delegation: delegationOf,
	autoSweep: autoSweepOf,
	source,
}: AutomaticPaymentsModalProps = $props();

const modal = useModal();
const delegation = $derived(delegationOf());
const autoSweep = $derived(autoSweepOf());
const grant = $derived(delegation.delegatedSigner);
const step = untrack(() => signerStep(grant));
const restartNote = $derived(
	grant?.thawEndsAt
		? `You can allow spending again from ${formatDateTime(grant.thawEndsAt)}.`
		: 'You can allow spending again once it is off.'
);
</script>

{#if grant === null || step === SignerStep.Authorize}
	<AutomaticPaymentsAuthorize
		{delegation}
		{autoSweep}
		{source}
		replacing={grant !== null}
	/>
{:else if step === SignerStep.Extend}
	<AutomaticPaymentsLimits {grant} {delegation} {source} />
{:else}
	<ModalHeader>Spending permission is turning off</ModalHeader>
	<ModalBody>
		<p class="text-(--text-muted) text-sm">
			{`${restartNote} Until then, nothing new can start, and what is running soon pauses.`}
		</p>
	</ModalBody>
	<ModalFooter cancel={false}>
		{#snippet primary()}
			<Chip variant="primary" onclick={() => modal.settle()}>Got it</Chip>
		{/snippet}
	</ModalFooter>
{/if}
