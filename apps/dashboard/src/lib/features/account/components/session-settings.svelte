<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const UNKNOWN_IP = 'Unknown IP';
</script>

<script lang="ts">
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	revokeOtherSessionsMutationOptions,
	revokeSessionMutationOptions,
	sessionsQueryOptions,
} from '#lib/api/account/sessions.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import QueryView from '#lib/components/feedback/query-view.svelte';
import SettingsResourceRow from '#lib/components/settings/settings-resource-row.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import Skeleton, {
	SKELETON_SECTION_ROWS,
} from '#lib/components/ui/skeleton/skeleton.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import { deviceLabel } from '#lib/features/account/lib/user-agent.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import SettingsGroupCell from '#lib/features/organizations/components/settings/settings-group-cell.svelte';
import LogOut from '~icons/keyline-icons/log-out-two-tone';
import MonitorSmartphone from '~icons/keyline-icons/monitor-smartphone-two-tone';

const auth = getAuth();
const sessionsQuery = createQuery(() => sessionsQueryOptions());
const revoke = createMutation(() => revokeSessionMutationOptions());
const revokeOthers = createMutation(() => revokeOtherSessionsMutationOptions());
const currentToken = $derived(auth.session?.session.token);
const sessions = $derived(
	[...(sessionsQuery.data ?? [])].sort(
		(left, right) =>
			Number(right.token === currentToken) - Number(left.token === currentToken)
	)
);
const otherCount = $derived(
	sessions.filter((session) => session.token !== currentToken).length
);
function requestRevoke(token: string, device: string): void {
	void confirm({
		title: 'Sign out device',
		text: [{ text: device, bold: true }, ' is signed out immediately.'],
		confirmLabel: 'Sign out device',
		tone: ConfirmTone.Danger,
		action: () => revoke.mutateAsync(token),
	});
}

function requestSignOutOthers(): void {
	void confirm({
		title: 'Sign out other devices',
		text: 'Every other device is signed out. This device stays signed in.',
		confirmLabel: 'Sign out others',
		tone: ConfirmTone.Danger,
		action: () => revokeOthers.mutateAsync(undefined),
	});
}
</script>

{#snippet currentBadge()}
	<Badge size="pill">This device</Badge>
{/snippet}

<SectionCard title="Sessions">
	<QueryView
		query={sessionsQuery}
		errorMessage="Couldn't load sessions"
		variant="inline"
	>
		{#snippet pending()}
			<SettingsGroupCell>
				<Skeleton class="h-10" repeat={SKELETON_SECTION_ROWS} fade />
			</SettingsGroupCell>
		{/snippet}
		{#each sessions as session (session.token)}
			{const isCurrent = $derived(session.token === currentToken)}
			{const device = $derived(deviceLabel(session.userAgent))}
			{#snippet sessionMeta()}
				{session.ipAddress || UNKNOWN_IP}
				· signed in
				<Timestamp value={session.createdAt} class="text-(--text-muted)" />
			{/snippet}
			<SettingsResourceRow
				title={device}
				meta={sessionMeta}
				icon={MonitorSmartphone}
				badge={isCurrent ? currentBadge : undefined}
				actions={isCurrent
					? undefined
					: [
							{
								icon: LogOut,
								label: 'Sign out',
								destructive: true,
								onSelect: () => requestRevoke(session.token, device),
							},
						]}
				actionsLabel={`${device} actions`}
			/>
		{:else}
			<SettingsGroupCell tone="muted">
				There are no active sessions.
			</SettingsGroupCell>
		{/each}
		<SettingsGroupCell>
			<Chip
				variant="destructive-secondary"
				size="compact"
				disabledReason={otherCount === 0
					? 'No other devices are signed in'
					: undefined}
				onclick={requestSignOutOthers}
			>
				Sign out other devices
			</Chip>
		</SettingsGroupCell>
	</QueryView>
</SectionCard>
