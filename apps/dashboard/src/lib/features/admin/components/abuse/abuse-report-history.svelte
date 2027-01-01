<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { AbuseCaseActionRecord } from '@snapflow/api-client';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import AdminDetailCard from '#lib/features/admin/components/shared/admin-detail-card.svelte';
import AdminDetailRow from '#lib/features/admin/components/shared/admin-detail-row.svelte';
import { ABUSE_CASE_ACTION_LABEL } from '#lib/features/admin/lib/lists/abuse-reports-list.ts';
import History from '~icons/keyline-icons/history-two-tone';

interface AbuseReportHistoryProps {
	actions: readonly AbuseCaseActionRecord[];
}

let { actions }: AbuseReportHistoryProps = $props();
</script>

{#if actions.length === 0}
	<EmptyState icon={History} title="No actions taken yet" />
{:else}
	<AdminDetailCard title="Actions">
		{#each actions as record (`${record.action}-${record.createdAt}`)}
			<AdminDetailRow
				label={ABUSE_CASE_ACTION_LABEL[record.action]}
				info={record.note ?? undefined}
			>
				<Timestamp value={record.createdAt} />
			</AdminDetailRow>
		{/each}
	</AdminDetailCard>
{/if}
