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
	ApplicationDetail,
	setApplicationDetail,
} from '#lib/features/applications/state/application-detail.svelte.ts';
import { hasRepository } from '#lib/features/git-sources/lib/git-source.ts';
import ServiceDetailView from '#lib/features/services/components/service-detail-view.svelte';

interface ApplicationDetailViewProps {
	projectId: string;
	environmentId: string;
	applicationId: string;
	children: Snippet;
}

let {
	projectId,
	environmentId,
	applicationId,
	children,
}: ApplicationDetailViewProps = $props();

const application = setApplicationDetail(
	new ApplicationDetail(() => applicationId)
);
</script>

<ServiceDetailView
	kind={ServiceKind.Application}
	{projectId}
	{environmentId}
	serviceId={applicationId}
	hasRepository={application.query.data !== undefined &&
		hasRepository(application.query.data)}
>
	{@render children()}
</ServiceDetailView>
