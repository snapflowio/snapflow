<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import SectionCard from '#lib/components/detail/section-card.svelte';
import LogViewer from '#lib/components/log-viewer/log-viewer.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import StatusLabel from '#lib/components/ui/status/status-label.svelte';
import MachinePageFrame from '#lib/features/machines/components/detail/machine-page-frame.svelte';
import {
	releaseDetails,
	releaseSummary,
	updateFailureLines,
} from '#lib/features/machines/lib/detail/machine-software.ts';
import { MachinePage } from '#lib/features/machines/lib/machine-routes.ts';
import { getMachineDetail } from '#lib/features/machines/state/machine-detail.svelte.ts';

const UPDATE_LOG_FILENAME = 'snapflow-update.txt';
const NOT_REPORTED = 'Not reported yet';

const detail = getMachineDetail();
const machine = $derived(detail.machine);
const services = $derived(machine.serviceHealth ?? []);
const failureLines = $derived(updateFailureLines(machine.updateStatus));
</script>

<MachinePageFrame page={MachinePage.Software}>
	<SectionCard title="Release" body="flush">
		<SettingsRows>
			<SettingsRow
				label="Snapflow"
				info={machine.updateStatus
					? releaseDetails(machine, machine.updateStatus)
					: undefined}
			>
				{releaseSummary(machine)}
			</SettingsRow>
		</SettingsRows>
	</SectionCard>
	<SectionCard title="Services" body="flush">
		<SettingsRows>
			{#each services as service (service.serviceName)}
				<SettingsRow label={service.serviceName}>
					<StatusLabel
						label={service.healthy ? 'Healthy' : 'Unhealthy'}
						shape={service.healthy ? 'check' : 'cross'}
						tone={service.healthy ? 'success' : 'error'}
						description={service.errorReason}
					/>
				</SettingsRow>
			{:else}
				<SettingsRow label="Services">{NOT_REPORTED}</SettingsRow>
			{/each}
		</SettingsRows>
	</SectionCard>
	{#if failureLines.length > 0}
		<SectionCard title="Last update">
			<LogViewer
				lines={failureLines}
				filename={UPDATE_LOG_FILENAME}
				class="h-60"
			/>
		</SectionCard>
	{/if}
</MachinePageFrame>
