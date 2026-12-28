<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { SupportAccessGrant } from '@snapflow/api-client';
import SectionCard from '#lib/components/detail/section-card.svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import SettingsResourceRow from '#lib/components/settings/settings-resource-row.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import {
	SUPPORT_ACCESS_STATUS_BADGE,
	supportAccessGrantMeta,
	supportAccessGrantStatus,
	supportAccessGrantTitle,
} from '#lib/features/support-access/lib/support-access-grant.ts';

interface SupportAccessGrantListProps {
	grants: readonly SupportAccessGrant[];
	actions: (grant: SupportAccessGrant) => readonly ResourceRowAction[];
}

let { grants, actions }: SupportAccessGrantListProps = $props();
</script>

<SectionCard title={`Grants (${grants.length})`}>
	{#each grants as grant (grant.id)}
		{@const status =
			SUPPORT_ACCESS_STATUS_BADGE[supportAccessGrantStatus(grant)]}
		{#snippet badge()}
			<Badge size="sm" variant={status.variant}>{status.label}</Badge>
		{/snippet}
		<SettingsResourceRow
			title={supportAccessGrantTitle(grant)}
			meta={supportAccessGrantMeta(grant)}
			{badge}
			dimmed={!grant.active}
			actions={actions(grant)}
		/>
	{/each}
</SectionCard>
