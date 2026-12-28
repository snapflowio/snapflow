<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import {
	type DeploymentListItem,
	DeploymentStatus,
} from '@snapflow/api-client';

interface DeploymentQueueSummaryProps {
	deployments: readonly DeploymentListItem[];
}

const NOTHING_WAITING_LABEL = 'Nothing waiting';
const UNDER_A_MINUTE_LABEL = 'Under a minute';
const CAPTION_SEPARATOR = ' · ';
const SUMMARY_COLUMNS = 3;
</script>

<script lang="ts">
import {
	MILLISECONDS_PER_MINUTE,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import Stat from '#lib/components/stat/stat.svelte';
import StatGroup from '#lib/components/stat/stat-group.svelte';
import { minuteClock } from '#lib/utils/clock.svelte.ts';
import { DurationStyle, formatDuration } from '#lib/utils/format.ts';

let { deployments }: DeploymentQueueSummaryProps = $props();

const queued = $derived(
	deployments.filter(({ status }) => status === DeploymentStatus.Queued)
);
const running = $derived(
	deployments.filter(({ status }) => status === DeploymentStatus.Running)
);
const oldest = $derived(
	queued.reduce<DeploymentListItem | null>(
		(current, deployment) =>
			!current || deployment.createdAt < current.createdAt
				? deployment
				: current,
		null
	)
);
const oldestWait = $derived.by(() => {
	if (!oldest) return NOTHING_WAITING_LABEL;
	const minutes = Math.floor(
		(minuteClock.now - new Date(oldest.createdAt).getTime()) /
			MILLISECONDS_PER_MINUTE
	);
	return minutes < 1
		? UNDER_A_MINUTE_LABEL
		: formatDuration(minutes * SECONDS_PER_MINUTE, DurationStyle.Compact);
});
const oldestCaption = $derived(
	oldest?.service
		? [oldest.service.name, oldest.service.projectName].join(CAPTION_SEPARATOR)
		: null
);
</script>

<StatGroup columns={SUMMARY_COLUMNS} label="Queue summary">
	<Stat label="Queued" value={String(queued.length)} />
	<Stat label="Running" value={String(running.length)} />
	<Stat label="Oldest wait" value={oldestWait} caption={oldestCaption} />
</StatGroup>
