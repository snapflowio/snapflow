<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import LabeledCheckbox from '#lib/components/ui/checkbox/labeled-checkbox.svelte';
import { exactUsd } from '#lib/features/account/lib/account-deletion.ts';
import type { AccountDeletionChoice } from '#lib/features/account/state/account-deletion.svelte.ts';
import AccountDeletionCredit from './account-deletion-credit.svelte';

interface AccountDeletionForfeitProps {
	choice: AccountDeletionChoice;
}

let { choice }: AccountDeletionForfeitProps = $props();

const amount = $derived(exactUsd(choice.blockers.customerFundsMicroUsd));
</script>

<div class="flex flex-col gap-3">
	<AccountDeletionCredit blockers={choice.blockers} />
	<LabeledCheckbox
		bind:checked={choice.forfeitAccepted}
		description="Withdrawing it would cost about as much in fees. Snapflow keeps a record that you gave it up."
	>
		{`I give up the ${amount} left in my account`}
	</LabeledCheckbox>
</div>
