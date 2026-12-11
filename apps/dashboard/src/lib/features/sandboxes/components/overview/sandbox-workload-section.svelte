<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const READY_LABEL = 'Ready';
const NOT_READY_LABEL = 'Waiting for the readiness check';
const RESTART_LIMIT_LABEL = 'limit reached';
const READINESS_INFO =
	'The workload is ready once its readiness check passes. Readiness resets on every restart.';
const RESTARTS_INFO =
	'Times the workload was restarted in the sandbox before it last ended.';
</script>

<script lang="ts">
import { type Sandbox, SandboxState } from '@snapflow/api-client';
import ContextCard from '#lib/components/detail/context-card.svelte';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import { terminationSummary } from '#lib/features/sandboxes/lib/sandbox-termination.ts';

let { sandbox }: { sandbox: Sandbox } = $props();

const termination = $derived(sandbox.termination);
const summary = $derived(
	termination ? terminationSummary(termination, sandbox) : null
);
const showsReadiness = $derived(
	Boolean(sandbox.workload?.readiness) && sandbox.state === SandboxState.Started
);
const restartsLabel = $derived(
	termination?.restartLimitReached
		? `${termination.restarts} · ${RESTART_LIMIT_LABEL}`
		: String(termination?.restarts ?? 0)
);
</script>

{#if showsReadiness || (termination && summary)}
	<ContextCard title="Workload">
		<KeyValueList framed={false} label="Workload">
			{#if showsReadiness}
				<KeyValueRow
					label="Readiness"
					info={READINESS_INFO}
					value={sandbox.workloadReady ? READY_LABEL : NOT_READY_LABEL}
				/>
			{/if}
			{#if termination && summary}
				<KeyValueRow
					label="Last exit"
					info={summary.guidance}
					value={summary.title}
				/>
				{#if termination.exitCode !== undefined}
					<KeyValueRow label="Exit code" mono value={termination.exitCode} />
				{/if}
				{#if termination.signal}
					<KeyValueRow label="Signal" mono value={termination.signal} />
				{/if}
				<KeyValueRow
					label="Restarts"
					info={RESTARTS_INFO}
					value={restartsLabel}
				/>
				<KeyValueRow label="Ended">
					<Timestamp value={termination.at} />
				</KeyValueRow>
				{#if termination.message}
					<KeyValueRow label="Message" value={termination.message} />
				{/if}
			{/if}
		</KeyValueList>
	</ContextCard>
{/if}
