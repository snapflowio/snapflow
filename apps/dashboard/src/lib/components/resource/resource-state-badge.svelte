<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { BadgeVariant } from '#lib/components/ui/badge.svelte';
import type {
	StatusRingShape,
	StatusRingTone,
} from '#lib/components/ui/status/status-ring.svelte';
import { sentenceCase } from '#lib/utils/text.ts';

export type ResourceStateBadgeVariant = 'pill' | 'inline';
export type ResourceStateBadgeSize = 'sm' | 'md';

const INLINE_SIZE_CLASS: Record<ResourceStateBadgeSize, string> = {
	sm: 'gap-1.5 text-(--text-muted) text-xs',
	md: 'gap-2 text-(--text-primary) text-sm',
};

type StateKind = 'success' | 'error' | 'transitional' | 'attention' | 'idle';

const ERROR_STATES: ReadonlySet<string> = new Set([
	'build_failed',
	'crashed',
	'delisted',
	'denied',
	'blocked',
	'error',
	'failed',
	'forfeited',
	'lost',
	'machine_unavailable',
	'overdue',
	'restore_failed',
	'revoked',
	'suspended',
	'unhealthy',
]);
const TRANSITIONAL_STATES: ReadonlySet<string> = new Set([
	'archiving',
	'building',
	'building_snapshot',
	'capturing',
	'creating',
	'deleting',
	'destroying',
	'forking',
	'pausing',
	'pending',
	'pending_build',
	'pending_placement',
	'pulling',
	'resizing',
	'restarting',
	'restoring',
	'resuming',
	'sent',
	'snapshotting',
	'starting',
	'stopping',
]);
const ATTENTION_STATES: ReadonlySet<string> = new Set([
	'awaiting_treasury',
	'deferred',
	'degraded',
	'delisting_candidate',
	'needs_response',
	'open',
	'pending_review',
	'released',
	'requires_action',
	'stopped_for_funds',
	'suspension_proposed',
	'throttled',
	'under_review',
	'unreachable',
]);
const SUCCESS_STATES: ReadonlySet<string> = new Set([
	'active',
	'approved',
	'available',
	'claimed',
	'cleared',
	'healthy',
	'licensed',
	'paid',
	'passed',
	'posted',
	'ready',
	'resolved',
	'running',
	'started',
	'succeeded',
	'transferred',
	'verified',
	'won',
]);

const KIND_BADGE: Record<StateKind, BadgeVariant> = {
	success: 'success',
	error: 'error',
	transitional: 'neutral',
	attention: 'warning',
	idle: 'neutral',
};

const KIND_RING: Record<
	StateKind,
	{ shape: StatusRingShape; tone: StatusRingTone }
> = {
	success: { shape: 'check', tone: 'success' },
	error: { shape: 'cross', tone: 'error' },
	transitional: { shape: 'dashed', tone: 'neutral' },
	attention: { shape: 'alert', tone: 'warning' },
	idle: { shape: 'empty', tone: 'neutral' },
};

function stateKind(state: string): StateKind {
	if (SUCCESS_STATES.has(state)) return 'success';
	if (ERROR_STATES.has(state)) return 'error';
	if (TRANSITIONAL_STATES.has(state)) return 'transitional';
	if (ATTENTION_STATES.has(state)) return 'attention';
	return 'idle';
}
</script>

<script lang="ts">
import Badge from '#lib/components/ui/badge.svelte';
import StatusRing from '#lib/components/ui/status/status-ring.svelte';
import Tooltip from '#lib/components/ui/tooltip/tooltip.svelte';
import { cn } from '#lib/utils/utils.ts';

interface ResourceStateBadgeProps {
	readonly errorReason?: string | null;
	readonly label?: string;
	readonly state?: string;
	readonly size?: ResourceStateBadgeSize;
	readonly variant?: ResourceStateBadgeVariant;
}

let {
	errorReason,
	label,
	state,
	size = 'md',
	variant = 'pill',
}: ResourceStateBadgeProps = $props();

const normalizedState = $derived(state?.trim().toLowerCase() || 'unknown');
const kind = $derived(stateKind(normalizedState));
const ring = $derived(KIND_RING[kind]);
const text = $derived(label ?? sentenceCase(normalizedState));
</script>

{#snippet icon(extra: Record<string, unknown>)}
	<span {...extra} class="inline-flex shrink-0">
		<StatusRing
			shape={ring.shape}
			tone={ring.tone}
			live={kind === 'transitional'}
		/>
	</span>
{/snippet}

{#if variant === 'pill'}
	<Badge
		variant={KIND_BADGE[kind]}
		size="sm"
		live={kind === 'transitional'}
		tooltip={errorReason ?? undefined}
	>
		{text}
	</Badge>
{:else}
	<span class={cn('inline-flex min-w-0 items-center', INLINE_SIZE_CLASS[size])}>
		{#if errorReason}
			<Tooltip content={errorReason} tapToShow>
				{#snippet child({ props })}
					{@render icon({ ...props, tabindex: 0 })}
				{/snippet}
			</Tooltip>
		{:else}
			{@render icon({})}
		{/if}
		<span class="truncate">{text}</span>
	</span>
{/if}
