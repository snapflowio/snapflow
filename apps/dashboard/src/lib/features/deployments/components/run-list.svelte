<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Deployment } from '@snapflow/api-client';
import type { ViewedQuery } from '#lib/components/feedback/query-view.svelte';

interface RunListProps {
	query: ViewedQuery<readonly Deployment[]>;
	runHref: ((deploymentId: string) => string) | null;
	emptyMessage: string;
}
</script>

<script lang="ts">
import QueryView from '#lib/components/feedback/query-view.svelte';
import RunRows from './run-rows.svelte';

let { query, runHref, emptyMessage }: RunListProps = $props();
</script>

<QueryView
	{query}
	errorMessage="Couldn't load the runs"
	loadingMessage="Loading runs"
	variant="inline"
>
	{#snippet children(runs)}
		<RunRows {runs} {runHref} {emptyMessage} />
	{/snippet}
</QueryView>
