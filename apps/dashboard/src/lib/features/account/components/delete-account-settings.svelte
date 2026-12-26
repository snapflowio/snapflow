<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const DELETE_FAILED = 'Could not delete the account';
const SCHEDULE_FAILED = 'Could not schedule the account deletion';
const CHECK_FAILED = 'Could not check what blocks deleting the account';
</script>

<script lang="ts">
import {
	type AccountDeletionBlockers,
	AccountDeletionPlan,
	HeldFund,
} from '@snapflow/api-client';
import { FundingDialog } from '@snapflow/schemas/billing/constants/funding-dialog.constants';
import { createMutation, useQueryClient } from '@tanstack/svelte-query';
import { deleteUserAccount } from '#lib/api/auth/account.ts';
import { signOutMutationOptions } from '#lib/api/auth/session.ts';
import { quietMutation } from '#lib/api/client/mutation-meta.ts';
import {
	accountDeletionBlockersQueryOptions,
	deleteUserAccountForfeiting,
	scheduleUserAccountDeletion,
} from '#lib/api/deletion-blockers.ts';
import { userErrorMessage } from '#lib/api/errors/api-error-details.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import DeletionBlockers from '#lib/components/settings/deletion-blockers.svelte';
import { DeletionCheck } from '#lib/components/settings/deletion-check.svelte.ts';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import {
	type ConfirmOptions,
	ConfirmTone,
	confirm,
	confirmDetails,
} from '#lib/components/ui/modal/confirm.ts';
import { toast } from '#lib/components/ui/toast/toasts.svelte.ts';
import { exactUsd } from '#lib/features/account/lib/account-deletion.ts';
import { AccountDeletionChoice } from '#lib/features/account/state/account-deletion.svelte.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import { fundingDialogHref } from '#lib/features/billing/lib/funding/funding-dialog-link.ts';
import { Path } from '#lib/routing/paths.ts';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import AccountDeletionCredit from './account-deletion-credit.svelte';
import AccountDeletionForfeit from './account-deletion-forfeit.svelte';
import AccountDeletionWithdraw from './account-deletion-withdraw.svelte';
import ScheduledDeletionSettings from './scheduled-deletion-settings.svelte';

const auth = getAuth();
const queryClient = useQueryClient();
const signingOut = createMutation(() =>
	quietMutation(signOutMutationOptions())
);
let checking = $state(false);

function leaveDeletedAccount(): void {
	toast.success('Account deleted');
	void goto(resolve(Path.LOGIN), { replace: true });
}

function deleteText(email: string): ConfirmOptions['text'] {
	return [
		'This permanently deletes ',
		{ text: email, bold: true },
		' and every resource it owns. ',
		{ text: "This can't be undone.", error: true },
	];
}

function deleteOptions(
	blockers: AccountDeletionBlockers,
	email: string
): ConfirmOptions {
	const shared = {
		title: 'Delete account',
		text: deleteText(email),
		confirmLabel: 'Delete account',
		tone: ConfirmTone.Danger,
		friction: { typeName: email },
		failure: DELETE_FAILED,
	} satisfies Partial<ConfirmOptions>;
	const choice = new AccountDeletionChoice(blockers);
	switch (blockers.plan) {
		case AccountDeletionPlan.Ready:
			return {
				...shared,
				details: confirmDetails(AccountDeletionCredit, { blockers }),
				action: deleteUserAccount,
			};
		case AccountDeletionPlan.Forfeit:
			return {
				...shared,
				confirmLabel: `Give up ${exactUsd(blockers.customerFundsMicroUsd)} and delete`,
				details: confirmDetails(AccountDeletionForfeit, { choice }),
				disabledReason: choice.forfeitBlockedReason,
				action: () =>
					deleteUserAccountForfeiting(blockers.customerFundsMicroUsd),
			};
		case AccountDeletionPlan.Withdraw:
			return {
				...shared,
				confirmLabel: 'Withdraw everything and delete',
				details: confirmDetails(AccountDeletionWithdraw, { choice }),
				disabledReason: choice.withdrawBlockedReason,
				action: () => scheduleUserAccountDeletion(choice.destinationAddress),
				failure: SCHEDULE_FAILED,
			};
		case AccountDeletionPlan.Blocked: {
			const check = new DeletionCheck(Promise.resolve(blockers));
			return {
				...shared,
				details: confirmDetails(DeletionBlockers, { check }),
				disabledReason: () => check.blockedReason,
			};
		}
	}
}

async function afterScheduled(
	blockers: AccountDeletionBlockers
): Promise<void> {
	await queryClient.invalidateQueries({
		queryKey: accountDeletionBlockersQueryOptions().queryKey,
	});
	toast.success(
		'Account deletion scheduled. Check your email for the next steps.'
	);
	if (auth.activeOrganization?.personal !== true) return;
	if (blockers.heldFunds.includes(HeldFund.EscrowBalance)) {
		void goto(fundingDialogHref(FundingDialog.Withdraw));
	} else if (blockers.heldFunds.includes(HeldFund.WalletUsdc)) {
		void goto(resolve(Path.BILLING_WALLET));
	}
}

async function openDelete(): Promise<void> {
	const email = auth.user?.email ?? '';
	checking = true;
	let blockers: AccountDeletionBlockers;
	try {
		blockers = await queryClient.query(accountDeletionBlockersQueryOptions());
	} catch (error) {
		toast.error(CHECK_FAILED, { description: userErrorMessage(error) });
		return;
	} finally {
		checking = false;
	}
	const confirmed = await confirm(deleteOptions(blockers, email));
	if (!confirmed) return;
	if (blockers.plan === AccountDeletionPlan.Withdraw) {
		await afterScheduled(blockers);
		return;
	}
	signingOut.mutate(undefined, { onSettled: leaveDeletedAccount });
}
</script>

<ScheduledDeletionSettings>
	{#snippet idle()}
		<SectionCard>
			<SettingsRow
				label="Delete account"
				description="Permanently deletes your account and every resource it owns."
			>
				<Chip
					variant="destructive-secondary"
					size="compact"
					loading={checking}
					aria-label="Delete account"
					onclick={() => void openDelete()}
				>
					Delete
				</Chip>
			</SettingsRow>
		</SectionCard>
	{/snippet}
</ScheduledDeletionSettings>
