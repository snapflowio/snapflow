<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const LABEL = 'Spending permission';
const ALLOW_LABEL = 'Allow spending';
</script>

<script lang="ts">
import { EscrowSignerStatus } from '@snapflow/api-client';
import { FundingDialog } from '@snapflow/schemas/billing/constants/funding-dialog.constants';
import { createMutation } from '@tanstack/svelte-query';
import { getAddress } from 'viem';
import {
	revokeSignerMutationOptions,
	thawSignerMutationOptions,
} from '#lib/api/settlement/escrow-writes.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { signerSpentLabel } from '#lib/features/billing/lib/signer/signer-budget.ts';
import { signerStatus } from '#lib/features/billing/lib/signer/signer-status.ts';
import type { BillingFunding } from '#lib/features/billing/state/billing-funding.svelte.ts';
import type { BillingDialogs } from '#lib/features/billing/state/funding-dialog-request.svelte.ts';
import {
	DurationStyle,
	formatDate,
	formatDuration,
} from '#lib/utils/format.ts';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import Power from '~icons/keyline-icons/power-two-tone';
import PaymentRow from './payment-row.svelte';

interface AutomaticPaymentsRowProps {
	funding: BillingFunding;
	dialogs: BillingDialogs;
	signReason: string | null;
}

let { funding, dialogs, signReason }: AutomaticPaymentsRowProps = $props();

const revoke = createMutation(() => revokeSignerMutationOptions());
const thaw = createMutation(() => thawSignerMutationOptions());

const delegation = $derived(funding.delegation.data);
const grant = $derived(delegation?.delegatedSigner ?? null);
const active = $derived(grant?.status === EscrowSignerStatus.Active);
const thawing = $derived(grant?.status === EscrowSignerStatus.Thawing);
const changeLabel = $derived(active || thawing ? 'Change' : ALLOW_LABEL);
const info = $derived.by((): string | undefined => {
	if (!delegation) return undefined;
	const thaw = `Lowering the hourly limit takes ${formatDuration(delegation.windows.signerThawSeconds, DurationStyle.Long)}.`;
	return grant && active
		? `${signerSpentLabel(grant)}. Ends ${formatDate(grant.expiresAt)}. ${thaw}`
		: thaw;
});
const actions = $derived<ResourceRowAction[]>([
	{
		label: 'Turn off',
		icon: Power,
		destructive: true,
		visible: funding.canManage && active,
		disabledReason: signReason ?? undefined,
		onSelect: stop,
	},
	{
		label: 'Remove permission',
		icon: Bin2,
		destructive: true,
		visible:
			funding.canManage &&
			(thawing || grant?.status === EscrowSignerStatus.Revocable),
		disabledReason: thawing
			? 'Available once it is off'
			: (signReason ?? undefined),
		onSelect: revokeKey,
	},
]);

function stop(): void {
	if (!(grant && delegation)) return;
	const signer = getAddress(grant.signerAddress);
	void confirm({
		title: 'Turn off spending permission',
		text: [
			'Snapflow stops charging your balance for new usage. ',
			{
				text: `Running sandboxes and services soon pause. You can allow spending again after ${formatDuration(delegation.windows.signerThawSeconds, DurationStyle.Long)}.`,
				error: true,
			},
		],
		confirmLabel: 'Turn off',
		tone: ConfirmTone.Danger,
		action: () => thaw.mutateAsync({ funder: funding.source.funder, signer }),
	});
}

function revokeKey(): void {
	if (!(funding.signing && grant)) return;
	const signer = getAddress(grant.signerAddress);
	void confirm({
		title: 'Remove spending permission',
		text: [
			'Snapflow can no longer charge your balance. ',
			{
				text: 'Nothing can run until you allow spending again.',
				error: true,
			},
		],
		confirmLabel: 'Remove permission',
		tone: ConfirmTone.Danger,
		action: () => revoke.mutateAsync({ funder: funding.source.funder, signer }),
	});
}
</script>

<PaymentRow
	label={LABEL}
	description="Lets Snapflow charge your balance for what you run, up to your limits."
	{info}
	status={delegation ? signerStatus(grant) : null}
	query={funding.delegation}
	{actions}
>
	{#if funding.canManage}
		<Chip
			size="compact"
			variant="secondary"
			disabledReason={signReason}
			onclick={() => dialogs.show(FundingDialog.AutomaticPayments)}
			aria-label={`${changeLabel}: ${LABEL}`}
		>
			{changeLabel}
		</Chip>
	{/if}
</PaymentRow>
