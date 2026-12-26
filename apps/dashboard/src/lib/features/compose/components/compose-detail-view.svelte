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
	ComposeDetail,
	setComposeDetail,
} from '#lib/features/compose/state/compose-detail.svelte.ts';
import { hasRepository } from '#lib/features/git-sources/lib/git-source.ts';
import ServiceDetailView from '#lib/features/services/components/service-detail-view.svelte';

interface ComposeDetailViewProps {
	projectId: string;
	environmentId: string;
	composeId: string;
	children: Snippet;
}

let { projectId, environmentId, composeId, children }: ComposeDetailViewProps =
	$props();

const compose = setComposeDetail(new ComposeDetail(() => composeId));
</script>

<ServiceDetailView
	kind={ServiceKind.Compose}
	{projectId}
	{environmentId}
	serviceId={composeId}
	hasRepository={compose.query.data !== undefined &&
		hasRepository(compose.query.data)}
>
	{@render children()}
</ServiceDetailView>
