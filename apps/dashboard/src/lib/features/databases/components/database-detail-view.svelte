<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { ServiceKind } from '@snapflow/api-client';
import type { Snippet } from 'svelte';
import {
	DatabaseDetail,
	setDatabaseDetail,
} from '#lib/features/databases/state/database-detail.svelte.ts';
import ServiceDetailView from '#lib/features/services/components/service-detail-view.svelte';

interface DatabaseDetailViewProps {
	projectId: string;
	environmentId: string;
	databaseId: string;
	children: Snippet;
}

let {
	projectId,
	environmentId,
	databaseId,
	children,
}: DatabaseDetailViewProps = $props();

const detail = setDatabaseDetail(new DatabaseDetail(() => databaseId));
</script>

<ServiceDetailView
	kind={ServiceKind.Database}
	{projectId}
	{environmentId}
	serviceId={databaseId}
	databaseEngine={detail.query.data?.engine}
>
	{@render children()}
</ServiceDetailView>
