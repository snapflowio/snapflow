<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Sandbox, SandboxPrice } from '@snapflow/api-client';

interface SandboxSummaryCardProps {
	sandbox: Sandbox;
	price: SandboxPrice | undefined;
}
</script>

<script lang="ts">
import SectionCard from '#lib/components/detail/section-card.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import Money from '#lib/components/ui/money.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import { environmentHref } from '#lib/features/environments/lib/environment-routes.ts';
import { SANDBOX_MODE_LABELS } from '#lib/features/sandboxes/lib/create/create-sandbox-options.ts';
import { sandboxPlace } from '#lib/features/sandboxes/lib/sandbox-environment.ts';
import {
	formatExpectedStart,
	sandboxDesiredStateLabel,
	sandboxSourceLabel,
} from '#lib/features/sandboxes/lib/sandbox-state.ts';

let { sandbox, price }: SandboxSummaryCardProps = $props();

const labels = $derived(
	Object.entries(sandbox.labels).map(([key, value]) => `${key}=${value}`)
);
const place = $derived(sandboxPlace(sandbox));
const desiredStateDiffers = $derived(
	sandbox.desiredState !== undefined &&
		String(sandbox.desiredState) !== String(sandbox.state)
);
</script>

<SectionCard
	title="Details"
	description="What the sandbox was created from and when it was used."
	body="flush"
>
	<SettingsRows>
		{#if desiredStateDiffers}
			<SettingsRow label="Desired state">
				{sandboxDesiredStateLabel(sandbox.desiredState)}
			</SettingsRow>
		{/if}
		{#if sandbox.expectedStartSeconds != null}
			<SettingsRow label="Expected start">
				{formatExpectedStart(sandbox.expectedStartSeconds)}
			</SettingsRow>
		{/if}
		{#if place}
			{const { project, environment } = $derived(place)}
			<SettingsRow label="Environment">
				<a
					class="min-w-0 truncate rounded-sm text-link outline-none focus-visible:focus-ring"
					href={environmentHref(project.id, environment.id)}
				>
					{project.name}
					· {environment.name}
				</a>
			</SettingsRow>
		{/if}
		<SettingsRow label="Snapshot">
			<span class="min-w-0 truncate" title={sandbox.snapshot}>
				{sandboxSourceLabel(sandbox)}
			</span>
		</SettingsRow>
		<SettingsRow label="Type">{SANDBOX_MODE_LABELS[sandbox.mode]}</SettingsRow>
		{#if labels.length > 0}
			<SettingsRow label="Labels">
				{#each labels as label (label)}
					<Badge size="pill" class="max-w-full shrink" title={label}>
						<span class="min-w-0 truncate">{label}</span>
					</Badge>
				{/each}
			</SettingsRow>
		{/if}
		{#if price && price.maxHourlyPriceMicroUsd !== null}
			<SettingsRow label="Max price">
				<Money microUsd={price.maxHourlyPriceMicroUsd} unit="/h" />
			</SettingsRow>
		{/if}
		{#if sandbox.createdAt}
			<SettingsRow label="Created">
				<Timestamp value={sandbox.createdAt} />
			</SettingsRow>
		{/if}
		<SettingsRow label="Last activity">
			{#if sandbox.lastActivityAt}
				<Timestamp value={sandbox.lastActivityAt} />
			{:else}
				<span class="text-(--text-muted)">Never</span>
			{/if}
		</SettingsRow>
	</SettingsRows>
</SectionCard>
