<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import SandboxAttentionNotice from '#lib/features/sandboxes/components/sandbox-attention-notice.svelte';
import SandboxPageFrame from '#lib/features/sandboxes/components/sandbox-page-frame.svelte';
import { sandboxAttention } from '#lib/features/sandboxes/lib/sandbox-attention.ts';
import { SandboxPage } from '#lib/features/sandboxes/lib/sandbox-routes.ts';
import { getSandboxDetail } from '#lib/features/sandboxes/state/sandbox-detail.svelte.ts';
import SandboxCostCard from './sandbox-cost-card.svelte';
import SandboxStatTiles from './sandbox-stat-tiles.svelte';
import SandboxSummaryCard from './sandbox-summary-card.svelte';
import SandboxWorkloadCard from './sandbox-workload-card.svelte';

const detail = getSandboxDetail();
const sandbox = $derived(detail.sandbox);
const price = $derived(detail.priceQuery.data);
const attention = $derived(sandboxAttention(sandbox, price));
</script>

<SandboxPageFrame page={SandboxPage.Overview}>
	{#if attention}
		<SandboxAttentionNotice {attention} />
	{/if}
	<SandboxStatTiles {detail} />
	<SandboxSummaryCard {sandbox} {price} />
	<SandboxWorkloadCard {sandbox} />
	{#if detail.canReadBilling}
		<SandboxCostCard sandboxId={sandbox.id} />
	{/if}
</SandboxPageFrame>
