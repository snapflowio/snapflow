<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Schedule } from '@snapflow/api-client';

interface SchedulePanelProps {
	schedule: Schedule;
	runHref: ((deploymentId: string) => string) | null;
	onClose: () => void;
}

const OFF_LABEL = 'Off';
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { scheduleRunsQueryOptions } from '#lib/api/schedules.ts';
import PanelSection, {
	PANEL_CODE_CLASS,
} from '#lib/components/detail/panel-section.svelte';
import ResourceDetailsPanel from '#lib/components/resource/resource-details-panel.svelte';
import Stat from '#lib/components/stat/stat.svelte';
import StatGroup from '#lib/components/stat/stat-group.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import RunList from '#lib/features/deployments/components/run-list.svelte';
import { cronLabel } from '#lib/utils/cron.ts';
import { DurationStyle, formatDuration } from '#lib/utils/format.ts';

let { schedule, runHref, onClose }: SchedulePanelProps = $props();

const runsQuery = createQuery(() => scheduleRunsQueryOptions(schedule.id));
</script>

<ResourceDetailsPanel open title={schedule.name} width="wide" {onClose}>
	<div class="@container flex flex-col gap-4 pb-4">
		<StatGroup variant="plain" columns={2} label="Schedule details">
			<Stat
				size="sm"
				label="Schedule"
				value={cronLabel(schedule.cronExpression)}
			/>
			<Stat size="sm" label="Time zone" value={schedule.timezone} />
			<Stat size="sm" label="Next run">
				{#if schedule.nextRunAt}
					<Timestamp value={schedule.nextRunAt} />
				{:else}
					<span class="text-(--text-muted)">{OFF_LABEL}</span>
				{/if}
			</Stat>
			{#if schedule.serviceName}
				<Stat size="sm" label="Compose service" value={schedule.serviceName} />
			{/if}
			<Stat size="sm" label="Shell" value={schedule.shell} />
			<Stat
				size="sm"
				label="Timeout"
				value={formatDuration(schedule.timeoutSeconds, DurationStyle.Long)}
			/>
		</StatGroup>
		{#if schedule.disabledReason}
			<Notice
				tone="warning"
				title="Snapflow turned this schedule off"
				description={schedule.disabledReason}
			/>
		{/if}
	</div>
	<PanelSection title="Command">
		<pre
			class={[PANEL_CODE_CLASS, 'whitespace-pre-wrap']}
		>{schedule.command}</pre>
	</PanelSection>
	<PanelSection title="Recent runs">
		<RunList query={runsQuery} {runHref} emptyMessage="No runs yet." />
	</PanelSection>
</ResourceDetailsPanel>
