<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { SignerLimitChange } from '#lib/features/billing/state/signer-limit-draft.svelte.ts';

const LimitsStep = {
	Review: 'review',
	Edit: 'edit',
} as const;

type LimitsStep = (typeof LimitsStep)[keyof typeof LimitsStep];

const INTRO = 'Snapflow never charges your balance more than these limits.';
const EDIT_TITLE = 'Change limits';
const SUBMIT_LABELS = {
	[SignerLimitChange.Raise]: 'Raise limits',
	[SignerLimitChange.Extend]: 'Extend',
	[SignerLimitChange.Lower]: 'Lower limit',
} as const satisfies Record<SignerLimitChange, string>;
</script>

<script lang="ts">
import type {
	EscrowSignerGrant,
	VoucherDelegation,
} from '@snapflow/api-client';
import { SIGNER_BURST_HOURS } from '@snapflow/contracts/escrow';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { createMutation } from '@tanstack/svelte-query';
import { getAddress } from 'viem';
import {
	lowerSignerLimitMutationOptions,
	raiseSignerLimitMutationOptions,
} from '#lib/api/settlement/escrow-writes.ts';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { ModalSteps } from '#lib/components/ui/modal/modal-steps.svelte.ts';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import { dateUnixSeconds } from '#lib/features/billing/lib/escrow/escrow-terms.ts';
import type { FundingSource } from '#lib/features/billing/state/funding-source.svelte.ts';
import { SignerLimitDraft } from '#lib/features/billing/state/signer-limit-draft.svelte.ts';
import WalletTrackingStatus from '#lib/features/wallet/components/wallet-tracking-status.svelte';
import { ApprovalMark } from '#lib/features/wallet/state/approval-mark.svelte.ts';
import {
	DurationStyle,
	formatDate,
	formatDuration,
} from '#lib/utils/format.ts';
import { formatHourlyPrice, formatUsd } from '#lib/utils/usd.ts';
import ModalIntro from '../finance/modal-intro.svelte';
import SpendingLimitFields from './spending-limit-fields.svelte';

interface AutomaticPaymentsLimitsProps {
	grant: EscrowSignerGrant;
	delegation: VoucherDelegation;
	source: FundingSource;
}

let { grant, delegation, source }: AutomaticPaymentsLimitsProps = $props();

const modal = useModal();
const steps = new ModalSteps<LimitsStep>(LimitsStep.Review);
const draft = new SignerLimitDraft(
	() => grant,
	() => delegation
);
const raise = createMutation(() => raiseSignerLimitMutationOptions());
const lower = createMutation(() => lowerSignerLimitMutationOptions());
const pending = $derived(raise.isPending || lower.isPending);
const approval = new ApprovalMark(() => source.approvals);
const tracking = $derived(pending && approval.approved);
const locked = $derived(pending && !tracking);
const editing = $derived(steps.current === LimitsStep.Edit);
const thaw = $derived(
	formatDuration(delegation.windows.signerThawSeconds, DurationStyle.Long)
);
const intro = $derived.by(() => {
	switch (draft.change) {
		case SignerLimitChange.Raise:
			return grant.pendingHourlyCap
				? 'The new limits apply once the transaction confirms. This cancels the lower limit you scheduled.'
				: 'The new limits apply once the transaction confirms.';
		case SignerLimitChange.Extend:
			return grant.pendingHourlyCap
				? `This cancels the lower limit you scheduled, so the hourly limit stays ${formatUsd(grant.hourlyCap)}.`
				: 'Your work can keep running until the new date. The limits stay the same.';
		case SignerLimitChange.Lower:
			return `The lower limit starts after ${thaw}, so work that already ran still gets paid.`;
		default:
			return INTRO;
	}
});
const rows = $derived.by(() => {
	const expiry = dateUnixSeconds(grant.expiresAt);
	return {
		hourlyCap: changedValue(
			BigInt(grant.hourlyCap),
			draft.nextHourlyCap,
			usdLabel
		),
		spendCap: changedValue(
			BigInt(grant.spendCap),
			draft.nextSpendCap,
			usdLabel
		),
		expiry: changedValue(expiry, draft.nextExpiry, expiryLabel),
	};
});

modal.guard({
	pending: () => locked,
	dirty: () => draft.reveal.dirty && !pending,
});

function usdLabel(amount: bigint): string {
	return formatUsd(amount.toString());
}

function expiryLabel(expiry: bigint): string {
	return formatDate(new Date(Number(expiry) * MILLISECONDS_PER_SECOND));
}

function changedValue(
	current: bigint,
	next: bigint | null,
	label: (value: bigint) => string
): string {
	return next === null || next === current
		? label(current)
		: `${label(next)} (now ${label(current)})`;
}

function saveLimits(): void {
	draft.reveal.attempt();
	if (draft.error === null) steps.back();
}

function submit(): void {
	const hourlyCap = draft.nextHourlyCap;
	const spendCap = draft.nextSpendCap;
	const expiry = draft.nextExpiry;
	if (
		draft.change === null ||
		hourlyCap === null ||
		spendCap === null ||
		expiry === null ||
		pending
	) {
		return;
	}
	const signer = getAddress(grant.signerAddress);
	approval.start();
	const done = { onSuccess: () => modal.settle() };
	if (draft.change === SignerLimitChange.Lower) {
		lower.mutate({ funder: source.funder, signer, hourlyCap }, done);
	} else {
		raise.mutate(
			{
				funder: source.funder,
				signer,
				raise: { hourlyCap, spendCap, expiry },
			},
			done
		);
	}
}
</script>

{#snippet submitAction()}
	{#if draft.change === null && !pending}
		<Chip variant="primary" onclick={() => steps.go(LimitsStep.Edit)}>
			{EDIT_TITLE}
		</Chip>
	{:else}
		<Chip variant="primary" loading={pending} onclick={submit}>
			{SUBMIT_LABELS[draft.change ?? SignerLimitChange.Raise]}
		</Chip>
	{/if}
{/snippet}

<ModalHeader>{editing ? EDIT_TITLE : 'Spending permission'}</ModalHeader>
<ModalBody>
	<ModalViewport key={steps.current} direction={steps.direction}>
		{#if editing}
			<SpendingLimitFields {draft} totalHint="It can only go up." />
		{:else}
			<ModalIntro description={intro} />
			<div class="flex flex-col items-start gap-4">
				<KeyValueList
					framed={false}
					review
					label="Spending limits"
					class="w-full"
				>
					<KeyValueRow
						label="Hourly limit"
						info={`You use ${formatHourlyPrice(delegation.hourlySpendMicroUsd)} now. Unused hourly limit carries over for up to ${SIGNER_BURST_HOURS} hours. Lowering it takes ${thaw}.`}
						value={rows.hourlyCap}
					/>
					{#if grant.pendingHourlyCap &&
						grant.pendingEffectiveAt &&
						draft.change === null}
						<KeyValueRow
							label="Lower hourly limit"
							value={`${formatUsd(grant.pendingHourlyCap)} from ${formatDate(grant.pendingEffectiveAt)}`}
						/>
					{/if}
					<KeyValueRow label="Total limit" value={rows.spendCap} />
					<KeyValueRow label="Spent so far" value={formatUsd(grant.spent)} />
					<KeyValueRow label="Ends on" value={rows.expiry} />
				</KeyValueList>
				{#if draft.change !== null}
					<Chip
						size="compact"
						variant="secondary"
						disabled={pending}
						onclick={() => steps.go(LimitsStep.Edit)}
					>
						{EDIT_TITLE}
					</Chip>
				{/if}
			</div>
		{/if}
	</ModalViewport>
	{#if tracking}
		<WalletTrackingStatus />
	{/if}
</ModalBody>
{#if editing}
	<ModalFooter cancel={false}>
		{#snippet primary()}
			<Chip variant="primary" onclick={saveLimits}>Done</Chip>
		{/snippet}
	</ModalFooter>
{:else}
	<ModalFooter
		cancelLabel={tracking ? 'Close' : 'Cancel'}
		primary={submitAction}
	/>
{/if}
