<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import { serviceDeployTargetLabel } from '#lib/features/services/lib/service-details.ts';
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
import CurrentMachineCard from '#lib/features/workloads/components/placement/current-machine-card.svelte';

const RUNNING_DESCRIPTION =
	'Where the service runs now. All replicas share one machine.';
const PLANNED_DESCRIPTION =
	'Nothing runs now. The next start or deployment uses this machine.';

let { detail }: { detail: ServiceDetail } = $props();
</script>

<CurrentMachineCard
	description={detail.service.runningMachineId
		? RUNNING_DESCRIPTION
		: PLANNED_DESCRIPTION}
	machineId={detail.machineId}
	machine={detail.machine}
	location={detail.machine?.location}
	runtime={detail.service.machineRuntime}
>
	<SettingsRow label="Deploy target">
		{serviceDeployTargetLabel(
			detail.service,
			detail.environmentQuery.data?.deployTarget
		)}
	</SettingsRow>
</CurrentMachineCard>
