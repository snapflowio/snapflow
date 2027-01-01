<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { CreateMutationResult } from '@tanstack/svelte-query';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { confirm } from '#lib/components/ui/modal/confirm.ts';
import ServiceDeploymentsView from '#lib/features/deployments/components/service-deployments-view.svelte';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
import Ban from '~icons/keyline-icons/ban-two-tone';

interface QueuedServiceDeploymentsViewProps {
	cleanQueue: CreateMutationResult<unknown, Error, string>;
}

let { cleanQueue }: QueuedServiceDeploymentsViewProps = $props();

const permission = getOrganizationPermission();
const service = getServiceDetail();

const actions: readonly ResourceRowAction[] = $derived([
	{
		label: 'Cancel queued',
		icon: Ban,
		visible: permission.can({ deployments: ['cancel'] }),
		onSelect: requestCancel,
	},
]);

function requestCancel(): void {
	const serviceId = service.serviceId;
	void confirm({
		title: 'Cancel queued deployments',
		text: 'Every waiting deployment is cancelled. The running one continues.',
		confirmLabel: 'Cancel deployments',
		action: () => cleanQueue.mutateAsync(serviceId),
	});
}
</script>

<ServiceDeploymentsView {actions} />
