<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const EPHEMERAL_FILES_NOTICE =
	'Changes outside a mounted volume are lost on the next deploy.';
</script>

<script lang="ts">
import { ServiceMountType } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import { serviceMountsQueryOptions } from '#lib/api/services/mounts.ts';
import { openServiceFilesSession } from '#lib/api/services/runtime.ts';
import ServiceReplicaView from '#lib/features/services/components/containers/service-replica-view.svelte';
import { serviceSessionArgs } from '#lib/features/services/lib/containers/service-session.ts';
import { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
import { ServiceReplicas } from '#lib/features/services/state/service-replicas.svelte.ts';
import WorkloadFilesPane from '#lib/features/workloads/components/files/workload-files-pane.svelte';
import { WorkloadToolbox } from '#lib/features/workloads/state/workload-toolbox.svelte.ts';

const detail = getServiceDetail();
const replicas = new ServiceReplicas(() => detail.serviceId);
const mountsQuery = createQuery(() =>
	serviceMountsQueryOptions(detail.serviceId)
);
const toolbox = new WorkloadToolbox(() => ({
	...serviceSessionArgs(
		ServicePage.Files,
		replicas.reference,
		openServiceFilesSession
	),
	workloadId: replicas.selected ?? '',
	container: replicas.container,
}));
const volumePaths = $derived(
	(mountsQuery.data ?? [])
		.filter(
			({ type, serviceName }) =>
				type === ServiceMountType.Volume &&
				(replicas.container === null || serviceName === replicas.container)
		)
		.map(({ mountPath }) => mountPath)
);
</script>

<ServiceReplicaView page={ServicePage.Files} {replicas}>
	<WorkloadFilesPane {toolbox} notice={EPHEMERAL_FILES_NOTICE} {volumePaths} />
</ServiceReplicaView>
