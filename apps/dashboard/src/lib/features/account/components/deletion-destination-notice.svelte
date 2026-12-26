<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const DIFFERS_TITLE = 'Not the address you confirmed';
const PREFILLED_TITLE = 'Withdrawal for your account deletion';
</script>

<script lang="ts">
import Notice from '#lib/components/ui/notice.svelte';
import type { DeletionDestination } from '#lib/features/account/state/deletion-destination.svelte.ts';

interface DeletionDestinationNoticeProps {
	destination: DeletionDestination;
}

let { destination }: DeletionDestinationNoticeProps = $props();
</script>

{#if destination.address}
	{#if destination.differs}
		<Notice
			tone="warning"
			title={DIFFERS_TITLE}
			description={`When you scheduled the account deletion you chose ${destination.address}. Check the address before you send.`}
		/>
	{:else}
		<Notice
			tone="info"
			announce={false}
			title={PREFILLED_TITLE}
			description={`The address you chose when you scheduled the deletion is filled in: ${destination.address}.`}
		/>
	{/if}
{/if}
