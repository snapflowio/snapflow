<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { SandboxToolboxClient } from '#lib/api/sandboxes/toolbox.ts';

const LINE_BREAK = /\r?\n/;

interface DeploymentLogsProps {
	toolbox: SandboxToolboxClient;
	filename: string;
}
</script>

<script lang="ts">
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import { createQuery } from '@tanstack/svelte-query';
import { templateEntrypointLogsQueryOptions } from '#lib/api/templates.ts';
import LogViewer, {
	type LogViewerStatus,
} from '#lib/components/log-viewer/log-viewer.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';

let { toolbox, filename }: DeploymentLogsProps = $props();

const logs = createQuery(() => templateEntrypointLogsQueryOptions(toolbox));
const lines = $derived(
	logs.data?.output ? logs.data.output.trimEnd().split(LINE_BREAK) : []
);
const status = $derived.by((): LogViewerStatus => {
	if (logs.isError) return 'error';
	return logs.isPending ? 'waiting' : 'ready';
});
</script>

<div class="flex min-h-[28rem] flex-1 flex-col gap-3">
	<div class="flex justify-end">
		<Chip
			size="compact"
			variant="secondary"
			leftIcon={RefreshCw}
			loading={logs.isFetching}
			onclick={() => void logs.refetch()}
		>
			Refresh
		</Chip>
	</div>
	<LogViewer {lines} {status} {filename} errorMessage={logs.error?.message} />
</div>
