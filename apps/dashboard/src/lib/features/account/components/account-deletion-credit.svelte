<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { AccountDeletionBlockers } from '@snapflow/api-client';
import Notice from '#lib/components/ui/notice.svelte';
import { forfeitableCredit } from '#lib/features/account/lib/account-deletion.ts';

interface AccountDeletionCreditProps {
	blockers: AccountDeletionBlockers;
}

let { blockers }: AccountDeletionCreditProps = $props();

const credit = $derived(forfeitableCredit(blockers));
</script>

{#if credit}
	<Notice
		tone="warning"
		title={`${credit} of goodwill credit is given up`}
		description="Snapflow granted this credit as a courtesy. It is not paid out and ends with the account."
	/>
{/if}
