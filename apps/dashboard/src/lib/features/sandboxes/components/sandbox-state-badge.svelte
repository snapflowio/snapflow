<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { SandboxListItem } from '@snapflow/api-client';
import type { ComponentProps } from 'svelte';

type SandboxStateView = Parameters<typeof sandboxPaymentHold>[0] &
	Parameters<typeof sandboxStateReason>[0] &
	Pick<SandboxListItem, 'state'>;

interface SandboxStateBadgeProps {
	sandbox: SandboxStateView;
	variant?: ComponentProps<typeof ResourceStateBadge>['variant'];
}

const PAYMENT_HOLD_STATE = 'requires_action';
const PAYMENT_HOLD_LABEL = 'Payment hold';
</script>

<script lang="ts">
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import { sandboxPaymentHold } from '#lib/features/sandboxes/lib/sandbox-payment-hold.ts';
import { sandboxStateLabel } from '#lib/features/sandboxes/lib/sandbox-state.ts';
import { sandboxStateReason } from '#lib/features/sandboxes/lib/sandbox-termination.ts';

let { sandbox, variant }: SandboxStateBadgeProps = $props();

const hold = $derived(sandboxPaymentHold(sandbox));
</script>

{#if hold}
	<ResourceStateBadge
		{variant}
		errorReason={`${sandboxStateLabel(sandbox.state)}: ${hold.cause}`}
		label={PAYMENT_HOLD_LABEL}
		state={PAYMENT_HOLD_STATE}
	/>
{:else}
	<ResourceStateBadge
		{variant}
		errorReason={sandboxStateReason(sandbox)}
		label={sandboxStateLabel(sandbox.state)}
		state={sandbox.state}
	/>
{/if}
