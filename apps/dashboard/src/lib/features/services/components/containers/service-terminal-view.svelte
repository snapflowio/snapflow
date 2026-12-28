<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { showApiError } from '#lib/api/errors/show-api-error.ts';
import {
	openServiceTerminalSession,
	requestServiceTerminalAccess,
} from '#lib/api/services/runtime.ts';
import PaneConnecting from '#lib/components/feedback/pane-connecting.svelte';
import ServiceReplicaView from '#lib/features/services/components/containers/service-replica-view.svelte';
import { serviceSessionArgs } from '#lib/features/services/lib/containers/service-session.ts';
import { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
import { ServiceReplicas } from '#lib/features/services/state/service-replicas.svelte.ts';
import WorkloadTerminalPane from '#lib/features/workloads/components/terminal/workload-terminal-pane.svelte';
import WorkloadPaneError from '#lib/features/workloads/components/workload-pane-error.svelte';
import { WorkloadSystemSession } from '#lib/features/workloads/state/workload-system-session.svelte.ts';
import { openResolvedUrlInNewTab } from '#lib/utils/open-new-tab.ts';

const detail = getServiceDetail();
const replicas = new ServiceReplicas(() => detail.serviceId);
const session = new WorkloadSystemSession(() =>
	serviceSessionArgs(
		ServicePage.Terminal,
		replicas.reference,
		openServiceTerminalSession
	)
);

function openInNewTab(): void {
	const replica = replicas.reference;
	if (!replica) return;
	void openResolvedUrlInNewTab(
		async () => (await requestServiceTerminalAccess(replica)).url,
		(error) => showApiError(error, 'Failed to open the terminal')
	);
}
</script>

<ServiceReplicaView page={ServicePage.Terminal} {replicas}>
	{#if session.query.isPending}
		<PaneConnecting />
	{:else if !session.query.data}
		<WorkloadPaneError
			message={session.query.error?.message ??
				'The terminal could not be opened.'}
			onRetry={() => void session.refresh()}
		/>
	{:else}
		<WorkloadTerminalPane
			title={`Terminal for ${detail.service.name}`}
			url={session.query.data.url}
			onOpenInNewTab={openInNewTab}
		/>
	{/if}
</ServiceReplicaView>
