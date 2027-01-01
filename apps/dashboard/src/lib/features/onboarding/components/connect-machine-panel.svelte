<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { getPublicConfig } from '#lib/api/public-config.ts';
import StatusBlock from '#lib/components/detail/status-block.svelte';
import EnrollmentInstallCommand from '#lib/features/machines/components/enroll/enrollment-install-command.svelte';
import EnrollmentProgressSection from '#lib/features/machines/components/enroll/enrollment-progress-section.svelte';
import { machineRequirement } from '#lib/features/machines/lib/enroll/install-platform.ts';
import { MachineEnrollment } from '#lib/features/machines/state/machine-enrollment.svelte.ts';
import PlugZap from '~icons/keyline-icons/plug-zap-two-tone';

const enrollment = new MachineEnrollment();
const { windowsMachinesEnabled } = getPublicConfig();
</script>

<div class="flex flex-col gap-y-4">
	<p class="text-(--text-muted) text-sm">
		{machineRequirement(windowsMachinesEnabled)}
		It earns USDC once other teams can rent it.
	</p>
	<EnrollmentInstallCommand {enrollment} />
	{#if enrollment.progress.length > 0}
		<EnrollmentProgressSection {enrollment} />
	{:else if enrollment.created}
		<StatusBlock
			icon={PlugZap}
			title="Waiting for the machine"
			description="Run the command on the machine. It appears here once it connects."
		/>
	{/if}
</div>
