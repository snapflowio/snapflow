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
import { type Sandbox, WorkloadState } from '@snapflow/api-client';
import SectionCard from '#lib/components/detail/section-card.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import { terminationSummary } from '#lib/features/sandboxes/lib/sandbox-termination.ts';

let { sandbox }: { sandbox: Sandbox } = $props();

const termination = $derived(sandbox.termination);
const summary = $derived(
	termination ? terminationSummary(termination, sandbox) : null
);
const showsReadiness = $derived(
	Boolean(sandbox.workload?.readiness) &&
		sandbox.state === WorkloadState.Started
);
const restartsLabel = $derived(
	termination?.restartLimitReached
		? `${termination.restarts} · ${RESTART_LIMIT_LABEL}`
		: String(termination?.restarts ?? 0)
);
</script>

{#if showsReadiness || (termination && summary)}
	<SectionCard
		title="Workload"
		description="The command that runs in the sandbox."
		body="flush"
	>
		<SettingsRows>
			{#if showsReadiness}
				<SettingsRow label="Readiness" info={READINESS_INFO}>
					{sandbox.workloadReady ? READY_LABEL : NOT_READY_LABEL}
				</SettingsRow>
			{/if}
			{#if termination && summary}
				<SettingsRow label="Last exit" info={summary.guidance}>
					{summary.title}
				</SettingsRow>
				{#if termination.exitCode !== undefined}
					<SettingsRow label="Exit code">
						<span class="font-mono">{termination.exitCode}</span>
					</SettingsRow>
				{/if}
				{#if termination.signal}
					<SettingsRow label="Signal">
						<span class="font-mono">{termination.signal}</span>
					</SettingsRow>
				{/if}
				<SettingsRow label="Restarts" info={RESTARTS_INFO}>
					{restartsLabel}
				</SettingsRow>
				<SettingsRow label="Ended">
					<Timestamp value={termination.at} />
				</SettingsRow>
				{#if termination.message}
					<SettingsRow label="Message">{termination.message}</SettingsRow>
				{/if}
			{/if}
		</SettingsRows>
	</SectionCard>
{/if}
