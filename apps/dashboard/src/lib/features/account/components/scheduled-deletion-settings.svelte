<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { HeldFund } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import type { Snippet } from 'svelte';
import {
	accountDeletionBlockersQueryOptions,
	cancelAccountDeletionMutationOptions,
} from '#lib/api/deletion-blockers.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import { deletionSteps } from '#lib/components/settings/deletion-blockers.ts';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { confirm } from '#lib/components/ui/modal/confirm.ts';
import { exactUsd } from '#lib/features/account/lib/account-deletion.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import { Path } from '#lib/routing/paths.ts';
import { formatDateTime } from '#lib/utils/format.ts';
import { resolve } from '$app/paths';

interface ScheduledDeletionSettingsProps {
	idle: Snippet;
}

let { idle }: ScheduledDeletionSettingsProps = $props();

const SWITCH_ORGANIZATION =
	'Switch to your personal organization to withdraw from Billing.';

const auth = getAuth();
const blockers = createQuery(() => accountDeletionBlockersQueryOptions());
const cancelling = createMutation(() => cancelAccountDeletionMutationOptions());
const scheduled = $derived(blockers.data?.scheduledDeletion ?? null);
const steps = $derived(blockers.data ? deletionSteps(blockers.data) : []);
const personal = $derived(auth.activeOrganization?.personal === true);
const heldFunds = $derived(blockers.data?.heldFunds ?? []);
const walletFunds = $derived(heldFunds.includes(HeldFund.WalletUsdc));
const billingFunds = $derived(
	heldFunds.some((fund) => fund !== HeldFund.WalletUsdc)
);
const remaining = $derived(
	blockers.data ? exactUsd(blockers.data.customerFundsMicroUsd) : null
);

function cancelDeletion(): void {
	void confirm({
		title: 'Cancel account deletion',
		text: 'Your account stays open. Any withdrawal you already asked for still goes ahead.',
		confirmLabel: 'Cancel deletion',
		cancelLabel: 'Keep it scheduled',
		action: () => cancelling.mutateAsync(),
	});
}
</script>

{#if scheduled}
	<SectionCard
		title="Account deletion scheduled"
		description={`Scheduled on ${formatDateTime(new Date(scheduled.scheduledAt))}. Withdraw to ${scheduled.destinationAddress}; the account is deleted once the funds are gone. If the funds are still here on ${formatDateTime(new Date(scheduled.expiresAt))} the request expires, nothing is deleted and you have to schedule it again.`}
	>
		<SettingsRow
			label={remaining
				? `${remaining} still in the account`
				: 'Checking the balance'}
			description={[...steps, ...(personal ? [] : [SWITCH_ORGANIZATION])].join(
				'. '
			)}
		>
			<div class="flex gap-2">
				{#if personal && billingFunds}
					<Chip variant="secondary" size="compact" href={resolve(Path.BILLING)}>
						Open billing
					</Chip>
				{/if}
				{#if personal && walletFunds}
					<Chip
						variant="secondary"
						size="compact"
						href={resolve(Path.BILLING_WALLET)}
					>
						Open wallet
					</Chip>
				{/if}
				<Chip
					variant="destructive-secondary"
					size="compact"
					loading={cancelling.isPending}
					onclick={cancelDeletion}
				>
					Cancel deletion
				</Chip>
			</div>
		</SettingsRow>
	</SectionCard>
{:else}
	{@render idle()}
{/if}
