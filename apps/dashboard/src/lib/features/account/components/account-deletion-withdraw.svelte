<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import { exactUsd } from '#lib/features/account/lib/account-deletion.ts';
import type { AccountDeletionChoice } from '#lib/features/account/state/account-deletion.svelte.ts';
import AccountDeletionCredit from './account-deletion-credit.svelte';

interface AccountDeletionWithdrawProps {
	choice: AccountDeletionChoice;
}

let { choice }: AccountDeletionWithdrawProps = $props();

const destinationId = $props.id();
const amount = $derived(exactUsd(choice.blockers.customerFundsMicroUsd));
const forfeitMax = $derived(exactUsd(choice.blockers.forfeitMaxMicroUsd));
</script>

<div class="flex flex-col gap-3">
	<Notice
		tone="info"
		title={'Withdraw everything and delete my account'}
		description={`Your account still holds ${amount}. Snapflow schedules the deletion, then you withdraw it to the wallet below from Billing. Escrow withdrawals unlock after the withdrawal delay. The account is deleted once no more than ${forfeitMax} is left, and anything below that is given up. You can cancel until then.`}
	/>
	<AccountDeletionCredit blockers={choice.blockers} />
	<ModalField
		label="Withdraw to"
		for={destinationId}
		error={choice.destinationError}
		errorId={`${destinationId}-error`}
	>
		<ChipInput
			aria-describedby={`${destinationId}-error`}
			id={destinationId}
			class="font-mono"
			autocomplete="off"
			spellcheck={false}
			placeholder="Wallet or exchange deposit address (0x...)"
			bind:value={choice.destination}
			error={choice.destinationError !== null}
		/>
	</ModalField>
</div>
