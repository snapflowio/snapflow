<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const AuthorizeStep = {
	Review: 'review',
	Limits: 'limits',
	Start: 'start',
} as const;

type AuthorizeStep = (typeof AuthorizeStep)[keyof typeof AuthorizeStep];

const INTRO =
	'Snapflow charges your balance for what you run, and never more than these limits.';
const LIMITS_TITLE = 'Change limits';
const START_TITLE = 'Start right away';
const DEPOSITS_INFO =
	'USDC sent to your team wallet moves into your balance, except a little kept for network fees.';
</script>

<script lang="ts">
import type { AutoSweep, VoucherDelegation } from '@snapflow/api-client';
import {
	SIGNER_BURST_HOURS,
	type SignerScope,
} from '@snapflow/contracts/escrow';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { createMutation } from '@tanstack/svelte-query';
import { delegatedSignerMutationOptions } from '#lib/api/settlement/escrow-writes.ts';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { ModalSteps } from '#lib/components/ui/modal/modal-steps.svelte.ts';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import { AUTO_SWEEP_SETUP } from '#lib/features/billing/lib/funding/auto-sweep.ts';
import { ConsumerDeclaration } from '#lib/features/billing/state/consumer-declaration.svelte.ts';
import type { FundingSource } from '#lib/features/billing/state/funding-source.svelte.ts';
import { SignerScopeDraft } from '#lib/features/billing/state/signer-scope-draft.svelte.ts';
import WalletTrackingStatus from '#lib/features/wallet/components/wallet-tracking-status.svelte';
import { ApprovalMark } from '#lib/features/wallet/state/approval-mark.svelte.ts';
import {
	DurationStyle,
	formatDate,
	formatDuration,
} from '#lib/utils/format.ts';
import { formatUsd } from '#lib/utils/usd.ts';
import ModalIntro from '../finance/modal-intro.svelte';
import ConsumerOrderTerms from './consumer-order-terms.svelte';
import SpendingLimitFields from './spending-limit-fields.svelte';

interface AutomaticPaymentsAuthorizeProps {
	delegation: VoucherDelegation;
	autoSweep: AutoSweep;
	source: FundingSource;
	replacing: boolean;
}

let {
	delegation,
	autoSweep,
	source,
	replacing,
}: AutomaticPaymentsAuthorizeProps = $props();

const modal = useModal();
const steps = new ModalSteps<AuthorizeStep>(AuthorizeStep.Review);
const title = $derived.by(() => {
	if (steps.current === AuthorizeStep.Limits) return LIMITS_TITLE;
	if (steps.current === AuthorizeStep.Start) return START_TITLE;
	return replacing ? 'Allow spending again' : 'Allow spending';
});

const suggested = $derived(delegation.suggestedSignerScope);
const draft = new SignerScopeDraft(
	() => suggested,
	() => delegation.chainNowSeconds
);
const authorize = createMutation(() => delegatedSignerMutationOptions());
const declaration = new ConsumerDeclaration();
const approval = new ApprovalMark(() => source.approvals);
const pending = $derived(authorize.isPending);
const tracking = $derived(pending && approval.approved);
const locked = $derived(pending && !tracking);
const thaw = $derived(
	formatDuration(delegation.windows.signerThawSeconds, DurationStyle.Long)
);
const scope = $derived(draft.scope());

modal.guard({
	pending: () => locked,
	dirty: () => draft.reveal.dirty && !pending,
});

function saveLimits(): void {
	draft.reveal.attempt();
	if (scope) steps.back();
}

function submit(): void {
	if (!scope || pending) return;
	if (!declaration.ready) {
		steps.go(AuthorizeStep.Start);
		return;
	}
	const allowed = scope;
	declaration.request(() => allow(allowed));
}

function allow(scope: SignerScope): void {
	approval.start();
	authorize.mutate(
		{
			funder: source.funder,
			scope,
			autoSweep: autoSweep.enabled ? null : AUTO_SWEEP_SETUP,
		},
		{ onSuccess: () => modal.settle() }
	);
}
</script>

{#snippet backAction()}
	<Chip disabled={pending || declaration.requesting} onclick={steps.back}>
		Back
	</Chip>
{/snippet}

{#snippet allowAction()}
	<Chip
		variant="primary"
		loading={pending || declaration.requesting}
		disabled={!declaration.loaded ||
			(steps.current === AuthorizeStep.Start && !declaration.ready)}
		onclick={submit}
	>
		{steps.current === AuthorizeStep.Review && !declaration.ready
			? 'Continue'
			: 'Allow spending'}
	</Chip>
{/snippet}

<ModalHeader>{title}</ModalHeader>
<ModalBody>
	<ModalViewport key={steps.current} direction={steps.direction}>
		{#if steps.current === AuthorizeStep.Limits}
			<SpendingLimitFields
				{draft}
				totalHint="You can raise it later, but not lower it."
			/>
		{:else if steps.current === AuthorizeStep.Start}
			<ConsumerOrderTerms
				bind:requested={declaration.requested}
				needsRequest
				disabled={pending || declaration.requesting}
			/>
		{:else}
			<ModalIntro description={INTRO} />
			{#if scope}
				<div class="flex flex-col items-start gap-4">
					<KeyValueList
						framed={false}
						review
						label="Spending limits"
						class="w-full"
					>
						<KeyValueRow
							label="Hourly limit"
							info={`Unused hourly limit carries over for up to ${SIGNER_BURST_HOURS} hours. Lowering it takes ${thaw}.`}
							value={formatUsd(scope.hourlyCap.toString())}
						/>
						<KeyValueRow
							label="Total limit"
							value={formatUsd(scope.spendCap.toString())}
						/>
						<KeyValueRow
							label="Ends on"
							info={`Extend it before then to keep your work running. Turning it off sooner takes ${thaw}.`}
							value={formatDate(
								new Date(Number(scope.expiry) * MILLISECONDS_PER_SECOND)
							)}
						/>
						{#if !autoSweep.enabled}
							<KeyValueRow
								label="Deposits"
								info={DEPOSITS_INFO}
								value="Added to your balance automatically"
							/>
						{/if}
					</KeyValueList>
					<Chip
						size="compact"
						variant="secondary"
						disabled={pending}
						onclick={() => steps.go(AuthorizeStep.Limits)}
					>
						{LIMITS_TITLE}
					</Chip>
				</div>
			{/if}
		{/if}
	</ModalViewport>
	{#if tracking}
		<WalletTrackingStatus />
	{/if}
</ModalBody>
{#if steps.current === AuthorizeStep.Limits}
	<ModalFooter cancel={false}>
		{#snippet primary()}
			<Chip variant="primary" onclick={saveLimits}>Done</Chip>
		{/snippet}
	</ModalFooter>
{:else if steps.current === AuthorizeStep.Start && !tracking}
	<ModalFooter secondary={backAction} primary={allowAction} />
{:else}
	<ModalFooter
		cancelLabel={tracking ? 'Close' : 'Cancel'}
		primary={allowAction}
	/>
{/if}
