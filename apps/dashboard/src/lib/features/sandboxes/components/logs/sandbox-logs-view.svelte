<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const NO_LOGS_MESSAGE =
	'No logs yet. Output appears here once the sandbox runs.';
</script>

<script lang="ts">
import SandboxPageFrame from '#lib/features/sandboxes/components/sandbox-page-frame.svelte';
import { SandboxPage } from '#lib/features/sandboxes/lib/sandbox-routes.ts';
import { getSandboxDetail } from '#lib/features/sandboxes/state/sandbox-detail.svelte.ts';
import { SandboxLogs } from '#lib/features/sandboxes/state/sandbox-logs.svelte.ts';
import WorkloadLogsPane from '#lib/features/workloads/components/workload-logs-pane.svelte';

const detail = getSandboxDetail();
const logs = new SandboxLogs(() => detail.sandbox.id);
</script>

<SandboxPageFrame page={SandboxPage.Logs}>
	<WorkloadLogsPane
		{logs}
		filename={`${detail.sandbox.name}.log`}
		emptyMessage={NO_LOGS_MESSAGE}
	/>
</SandboxPageFrame>
