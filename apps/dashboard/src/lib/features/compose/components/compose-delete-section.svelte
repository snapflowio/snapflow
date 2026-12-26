<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { createMutation } from '@tanstack/svelte-query';
import { deployServiceMutationOptions } from '#lib/api/services/runtime.ts';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import ServiceDeleteSection from '#lib/features/services/components/general/service-delete-section.svelte';
import { deployFreshCopy } from '#lib/features/services/lib/service-lifecycle.ts';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

const service = getServiceDetail();
const deployFresh = createMutation(() => deployServiceMutationOptions());

function requestDeployFresh(): void {
	const serviceId = service.serviceId;
	void confirm({
		...deployFreshCopy(service.name),
		tone: ConfirmTone.Danger,
		action: async () => {
			const deployment = await deployFresh.mutateAsync({
				serviceId,
				freshVolumes: true,
			});
			service.showDeployment(deployment);
		},
	});
}
</script>

<ServiceDeleteSection detail={service}>
	{#if service.canDeploy}
		<SettingsRow
			label="Deploy with empty volumes"
			description="Deletes everything stored in the volumes of this project, then deploys it again."
		>
			<Chip
				variant="destructive-secondary"
				disabled={service.deploying}
				onclick={requestDeployFresh}
			>
				Delete data and deploy
			</Chip>
		</SettingsRow>
	{/if}
</ServiceDeleteSection>
