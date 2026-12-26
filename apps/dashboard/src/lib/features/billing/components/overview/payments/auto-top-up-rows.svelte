<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import ExternalLink from '@lucide/svelte/icons/external-link';
import Pause from '@lucide/svelte/icons/pause';
import Power from '@lucide/svelte/icons/power';
import type { AutoTopUp } from '@snapflow/api-client';
import { FundingDialog } from '@snapflow/schemas/billing/constants/funding-dialog.constants';
import { createMutation } from '@tanstack/svelte-query';
import { getAddress } from 'viem';
import { getPublicConfig } from '#lib/api/public-config.ts';
import {
	disableAutoTopUpMutationOptions,
	updateAutoTopUpMutationOptions,
} from '#lib/api/settlement/escrow-writes.ts';
import Play from '#lib/components/icons/play.svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import {
	AUTO_TOP_UP_CHANGE_LABELS,
	type AutoTopUpRow,
	autoTopUpInfo,
	autoTopUpRows,
	autoTopUpStatus,
	payerLabel,
} from '#lib/features/billing/lib/funding/auto-top-up-row.ts';
import { AutoTopUpState } from '#lib/features/billing/lib/funding/auto-top-up-state.ts';
import {
	PAYMENT_OFF,
	withNote,
} from '#lib/features/billing/lib/funding/payment-status.ts';
import type { BillingFunding } from '#lib/features/billing/state/billing-funding.svelte.ts';
import type { BillingDialogs } from '#lib/features/billing/state/funding-dialog-request.svelte.ts';
import {
	explorerName,
	explorerTransactionUrl,
	openExplorer,
} from '#lib/features/wallet/lib/explorer.ts';
import { shortAddress } from '#lib/features/wallet/lib/payment-wallet.ts';
import PaymentRow from './payment-row.svelte';

interface AutoTopUpRowsProps {
	funding: BillingFunding;
	dialogs: BillingDialogs;
	signReason: string | null;
}

let { funding, dialogs, signReason }: AutoTopUpRowsProps = $props();

const LABEL = 'Auto top-up';
const DESCRIPTION = 'Refills your balance from a wallet when it runs low.';
const { chainId } = getPublicConfig().settlement;
const disable = createMutation(() => disableAutoTopUpMutationOptions());
const update = createMutation(() => updateAutoTopUpMutationOptions());
const rows = $derived(
	funding.autoTopUps.data
		? autoTopUpRows(funding.autoTopUps.data, funding.pending.autoTopUpChanges)
		: []
);

function rowInfo(row: AutoTopUpRow): string | undefined {
	const info = autoTopUpInfo(row);
	return row.state === AutoTopUpState.On
		? withNote(funding.depositLimit?.automationNote ?? null, info)
		: info;
}

function turnOffReason(autoTopUp: AutoTopUp): string | undefined {
	if (funding.source.controlsPayer(autoTopUp.payerAddress)) return undefined;
	return autoTopUp.payerIsTeamWallet
		? (signReason ?? undefined)
		: `Connect ${shortAddress(autoTopUp.payerAddress)} to remove the terms from the chain. Pause stops top-ups without a wallet.`;
}

function autoTopUpActions(row: AutoTopUpRow): ResourceRowAction[] {
	if (!funding.canManage) return [];
	const { autoTopUp, state, pending } = row;
	const pendingHref = pending
		? explorerTransactionUrl(chainId, pending.transactionHash)
		: null;
	const payer = getAddress(autoTopUp.payerAddress);
	const { threshold } = autoTopUp;
	return [
		{
			label: `View on ${explorerName(chainId)}`,
			icon: ExternalLink,
			visible: pendingHref !== null,
			onSelect: () => {
				if (pendingHref) openExplorer(pendingHref);
			},
		},
		{
			label: 'Turn on',
			icon: Play,
			visible: state === AutoTopUpState.NotEnabled,
			onSelect: () => change(autoTopUp),
		},
		{
			label: 'Pause',
			icon: Pause,
			visible: state === AutoTopUpState.On || state === AutoTopUpState.Failing,
			disabledReason: update.isPending ? 'Pausing' : undefined,
			onSelect: () => update.mutate({ payer, paused: true, threshold }),
		},
		{
			label: 'Resume',
			icon: Play,
			visible: state === AutoTopUpState.Paused,
			onSelect: () => change(autoTopUp, true),
		},
		{
			label: 'Turn off',
			icon: Power,
			destructive: true,
			visible: Boolean(autoTopUp.terms) && state !== AutoTopUpState.Confirming,
			disabledReason: turnOffReason(autoTopUp),
			onSelect: () => turnOff(autoTopUp),
		},
	];
}

function change(autoTopUp: AutoTopUp | null, resume = false): void {
	funding.autoTopUpTarget = autoTopUp && { autoTopUp, resume };
	dialogs.show(FundingDialog.AutoTopUp);
}

function turnOff(autoTopUp: AutoTopUp): void {
	const customer = funding.source.customer;
	const payer = funding.source.controlsPayer(autoTopUp.payerAddress);
	if (!(customer && payer)) return;
	void confirm({
		title: 'Turn off auto top-up',
		text: [
			`Snapflow stops refilling your balance from ${payerLabel(autoTopUp)}. `,
			{
				text: 'Sandboxes and services stop when the balance runs out unless you add funds.',
				error: true,
			},
		],
		confirmLabel: 'Turn off',
		tone: ConfirmTone.Danger,
		action: () =>
			disable.mutateAsync({
				funder: funding.source.payerFunder(payer),
				customer,
			}),
	});
}
</script>

{#each rows as row (row.autoTopUp.payerAddress)}
	<PaymentRow
		label={row.label}
		description={DESCRIPTION}
		info={rowInfo(row)}
		status={autoTopUpStatus(row)}
		actions={autoTopUpActions(row)}
	>
		{#if funding.canManage}
			<Chip
				size="compact"
				variant="secondary"
				onclick={() => change(row.autoTopUp)}
				aria-label={`${AUTO_TOP_UP_CHANGE_LABELS[row.state]}: ${row.label}`}
			>
				{AUTO_TOP_UP_CHANGE_LABELS[row.state]}
			</Chip>
		{/if}
	</PaymentRow>
{:else}
	<PaymentRow
		label={LABEL}
		description={DESCRIPTION}
		status={funding.autoTopUps.data ? PAYMENT_OFF : null}
		query={funding.autoTopUps}
	>
		{#if funding.canManage}
			<Chip
				size="compact"
				variant="secondary"
				onclick={() => change(null)}
				aria-label={`${AUTO_TOP_UP_CHANGE_LABELS[AutoTopUpState.Off]}: ${LABEL}`}
			>
				{AUTO_TOP_UP_CHANGE_LABELS[AutoTopUpState.Off]}
			</Chip>
		{/if}
	</PaymentRow>
{/each}
