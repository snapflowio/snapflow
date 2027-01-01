<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { MachineTrust } from '@snapflow/api-client';
import { formatDateTime } from '#lib/utils/format.ts';

const NONE_LABEL = 'None';
const RESTRICTION_NOTE = 'It gets no new work for now.';

type ScoreKey =
	| 'reliabilityBasisPoints'
	| 'uptimeBasisPoints'
	| 'healthBasisPoints'
	| 'attestationBasisPoints';

const SCORES: readonly { key: ScoreKey; label: string }[] = [
	{ key: 'reliabilityBasisPoints', label: 'Reliability' },
	{ key: 'uptimeBasisPoints', label: 'Uptime' },
	{ key: 'healthBasisPoints', label: 'Health' },
	{ key: 'attestationBasisPoints', label: 'Attestation' },
];

type EvidenceKey =
	| 'successfulSamples'
	| 'machineAttributableFailures'
	| 'unattributedFailureCount'
	| 'platformObservedEventCount'
	| 'platformCausedEventCount'
	| 'quarantinedLineCount'
	| 'excludedWorkloadCount'
	| 'relapseCount';

const EVIDENCE: readonly { key: EvidenceKey; label: string }[] = [
	{ key: 'successfulSamples', label: 'Successful samples' },
	{ key: 'machineAttributableFailures', label: 'Machine failures' },
	{ key: 'unattributedFailureCount', label: 'Unattributed failures' },
	{ key: 'platformObservedEventCount', label: 'Platform-observed events' },
	{ key: 'platformCausedEventCount', label: 'Platform interruptions' },
	{ key: 'quarantinedLineCount', label: 'Quarantined billing lines' },
	{ key: 'excludedWorkloadCount', label: 'Excluded workloads' },
	{ key: 'relapseCount', label: 'Relapses' },
];

const GOOD_SCORE_BASIS_POINTS = 9_500;
const FAIR_SCORE_BASIS_POINTS = 8_000;

const SCORE_BADGE = {
	fair: { variant: 'warning', label: 'Fair' },
	low: { variant: 'error', label: 'Low' },
} as const;

function scoreBadge(basisPoints: number) {
	if (basisPoints >= GOOD_SCORE_BASIS_POINTS) return null;
	return basisPoints >= FAIR_SCORE_BASIS_POINTS
		? SCORE_BADGE.fair
		: SCORE_BADGE.low;
}

function restrictionTitle(trust: MachineTrust, now: number): string {
	return trust.restrictedUntil &&
		new Date(trust.restrictedUntil).getTime() > now
		? `Placement is restricted until ${formatDateTime(trust.restrictedUntil)}`
		: 'Placement is restricted';
}
</script>

<script lang="ts">
import SectionCard from '#lib/components/detail/section-card.svelte';
import StatusBlock from '#lib/components/detail/status-block.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import Stat from '#lib/components/stat/stat.svelte';
import StatGroup, { statColumns } from '#lib/components/stat/stat-group.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import Skeleton, {
	SKELETON_SECTION_ROWS,
} from '#lib/components/ui/skeleton/skeleton.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import MachinePageFrame from '#lib/features/machines/components/detail/machine-page-frame.svelte';
import { placementRestricted } from '#lib/features/machines/lib/detail/machine-attention.ts';
import { machineIsolation } from '#lib/features/machines/lib/detail/machine-isolation.ts';
import { MachinePage } from '#lib/features/machines/lib/machine-routes.ts';
import { getMachineDetail } from '#lib/features/machines/state/machine-detail.svelte.ts';
import { minuteClock } from '#lib/utils/clock.svelte.ts';
import { formatBasisPointsPercent, formatCount } from '#lib/utils/format.ts';
import { sentenceCase } from '#lib/utils/text.ts';
import ShieldCheck from '~icons/keyline-icons/shield-check-two-tone';

const detail = getMachineDetail();
const trust = $derived(detail.trust.data);
const isolation = $derived(trust ? machineIsolation(trust) : null);
</script>

{#snippet qualificationBadge()}
	{#if trust}
		<Badge
			size="sm"
			variant={trust.qualified ? 'success' : 'warning'}
			tooltip={trust.qualificationReasons.map(sentenceCase).join(', ') ||
				undefined}
		>
			{trust.qualified ? 'Qualified' : 'Not qualified'}
		</Badge>
	{/if}
{/snippet}

{#snippet moment(value: string | null | undefined)}
	{#if value}
		<Timestamp {value} />
	{:else}
		<span class="text-(--text-subtle)">{NONE_LABEL}</span>
	{/if}
{/snippet}

<MachinePageFrame page={MachinePage.Trust}>
	{#if detail.trust.isLoading}
		<Skeleton class="h-7" repeat={SKELETON_SECTION_ROWS} fade />
	{:else if !trust}
		<StatusBlock
			bordered
			icon={ShieldCheck}
			title="Awaiting assessment"
			description="The machine is assessed after its first benchmark and qualification check."
		/>
	{:else}
		{#if placementRestricted(trust)}
			<Notice
				tone="warning"
				title={restrictionTitle(trust, minuteClock.now)}
				description={RESTRICTION_NOTE}
				info={trust.restrictionReason
					? sentenceCase(trust.restrictionReason)
					: undefined}
			/>
		{/if}
		{#if isolation}
			<Notice {...isolation} />
		{/if}
		<StatGroup label="Scores" columns={statColumns(SCORES.length)}>
			{#each SCORES as score (score.key)}
				{const badge = $derived(scoreBadge(trust[score.key]))}
				{#snippet trailing()}
					{#if badge}
						<Badge size="sm" variant={badge.variant}>{badge.label}</Badge>
					{/if}
				{/snippet}
				<Stat
					label={score.label}
					value={formatBasisPointsPercent(trust[score.key])}
					{trailing}
				/>
			{/each}
		</StatGroup>
		<SectionCard
			title="Qualification"
			accessory={qualificationBadge}
			body="flush"
		>
			<SettingsRows>
				<SettingsRow label="Stage"
					>{sentenceCase(trust.trustStage)}</SettingsRow
				>
				<SettingsRow label="Expires">
					{@render moment(trust.qualificationExpiresAt)}
				</SettingsRow>
				<SettingsRow label="Probation ends">
					{@render moment(trust.probationEndsAt)}
				</SettingsRow>
			</SettingsRows>
		</SectionCard>
		<SectionCard title="Evidence" body="flush">
			<SettingsRows>
				{#each EVIDENCE as item (item.key)}
					<SettingsRow label={item.label}>
						<span
							class={trust[item.key] === 0 ? 'text-(--text-subtle)' : undefined}
						>
							{formatCount(trust[item.key])}
						</span>
					</SettingsRow>
				{/each}
			</SettingsRows>
		</SectionCard>
	{/if}
</MachinePageFrame>
