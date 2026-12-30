<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { UserAccessStatus } from '@snapflow/api-client';
import { AUTH_ROLE } from '#lib/api/auth/role.ts';

const ROLE_OPTIONS = [
	{ label: 'Admin', value: AUTH_ROLE.ADMIN },
	{ label: 'User', value: AUTH_ROLE.USER },
];
const SELF_REASON = 'You cannot change your own account here';
const BAN_INFO = 'Blocks sign-in and ends every active session.';
const UNTIL_UNBANNED = 'Until unbanned';
const EXPORT_PERIOD_INFO =
	'Until then the account can export its data. After it the account is deleted.';
const REINSTATE_INFO =
	'Takes back the end of the contract. The account is not deleted and its organizations are no longer suspended for it.';
const YES = 'Yes';
const NO = 'No';
const ACCESS_INFO = {
	[UserAccessStatus.Pending]:
		'On the waitlist. Approving lets them sign in and emails them.',
	[UserAccessStatus.Approved]: 'Can sign in.',
	[UserAccessStatus.Rejected]:
		'Rejected from the waitlist. They cannot sign in until approved.',
} as const satisfies Record<UserAccessStatus, string>;
</script>

<script lang="ts">
import type { AdminUser } from '@snapflow/api-client';
import { watch } from 'runed';
import PanelSection from '#lib/components/detail/panel-section.svelte';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import { ADMIN_PANEL_GROUP_CLASS } from '#lib/features/admin/lib/admin-layout.ts';
import {
	CONTRACT_ENDED_LABEL,
	NEVER_LOGGED_IN_LABEL,
	OFFLINE_LABEL,
	ONLINE_LABEL,
	userStatusBadge,
} from '#lib/features/admin/lib/lists/users-list.ts';
import {
	type AdminUserActions,
	canApproveAccess,
	canRejectAccess,
	isAdminUser,
	secondFactorLabel,
} from '#lib/features/admin/state/admin-user-actions.svelte.ts';
import { formatDateTime } from '#lib/utils/format.ts';

interface UserDetailsProps {
	user: AdminUser;
	online: boolean | null;
	actions: AdminUserActions;
}

let { user, online, actions }: UserDetailsProps = $props();

const roleLabelId = $props.id();
let accessGroup = $state<HTMLElement | null>(null);
const self = $derived(actions.isSelf(user));
const selfReason = $derived(self ? SELF_REASON : undefined);
const currentRole = $derived(
	isAdminUser(user) ? AUTH_ROLE.ADMIN : AUTH_ROLE.USER
);
const banInfo = $derived.by(() => {
	if (!user.banned) return BAN_INFO;
	const ends = user.banExpires
		? `Ends ${formatDateTime(user.banExpires)}`
		: UNTIL_UNBANNED;
	return user.banReason ? `${user.banReason} · ${ends}` : ends;
});
const status = $derived(userStatusBadge(user));
const accessInfo = $derived(
	user.accessDecidedAt
		? `${ACCESS_INFO[user.accessStatus]} Decided ${formatDateTime(user.accessDecidedAt)}.`
		: ACCESS_INFO[user.accessStatus]
);

watch(
	() => [user.accessStatus, user.banned],
	() => {
		if (document.activeElement === document.body) accessGroup?.focus();
	},
	{ lazy: true }
);
</script>

<div class="flex flex-col">
	<PanelSection title="Profile">
		<KeyValueList framed={false}>
			<KeyValueRow label="Status">
				<Badge size="sm" variant={status.variant}>{status.label}</Badge>
			</KeyValueRow>
			<KeyValueRow label="Name" value={user.name} />
			<KeyValueRow label="Email" value={user.email} copy={user.email} />
			<KeyValueRow
				label="Email verified"
				value={user.emailVerified ? YES : NO}
			/>
			<KeyValueRow label="Second factor" value={secondFactorLabel(user)} />
			{#if online !== null}
				<KeyValueRow
					label="Presence"
					value={online ? ONLINE_LABEL : OFFLINE_LABEL}
				/>
			{/if}
			<KeyValueRow
				label="Last login"
				value={user.lastLoginAt
					? formatDateTime(user.lastLoginAt)
					: NEVER_LOGGED_IN_LABEL}
			/>
			<KeyValueRow label="Joined" value={formatDateTime(user.createdAt)} />
		</KeyValueList>
	</PanelSection>
	{#if user.contractEndedAt}
		<PanelSection title="Contract">
			<div class={ADMIN_PANEL_GROUP_CLASS}>
				<KeyValueList framed={false}>
					<KeyValueRow label="State">
						<Badge size="sm" variant="warning">{CONTRACT_ENDED_LABEL}</Badge>
					</KeyValueRow>
					<KeyValueRow
						label="Ended"
						value={formatDateTime(user.contractEndedAt)}
					/>
					<KeyValueRow
						label="Export period ends"
						info={EXPORT_PERIOD_INFO}
						value={user.contractExportUntil
							? formatDateTime(user.contractExportUntil)
							: null}
					/>
				</KeyValueList>
				<SettingsRow
					layout="stacked"
					label="Reinstate"
					description={REINSTATE_INFO}
				>
					<Chip
						variant="secondary"
						size="compact"
						loading={actions.reinstateContract.isPending}
						disabledReason={selfReason}
						onclick={() => actions.confirmReinstateContract(user)}
					>
						Reinstate contract
					</Chip>
				</SettingsRow>
			</div>
		</PanelSection>
	{/if}
	<PanelSection title="Access">
		<section
			bind:this={accessGroup}
			aria-label="Access"
			tabindex="-1"
			class={[ADMIN_PANEL_GROUP_CLASS, 'outline-none']}
		>
			<SettingsRow layout="stacked" label="Waitlist" description={accessInfo}>
				{#if canApproveAccess(user) || canRejectAccess(user)}
					<div class="flex gap-2">
						{#if canApproveAccess(user)}
							<Chip
								variant="primary"
								size="compact"
								loading={actions.access.isPending}
								onclick={() => actions.approve(user)}
							>
								Approve
							</Chip>
						{/if}
						{#if canRejectAccess(user)}
							<Chip
								variant="secondary"
								size="compact"
								disabled={actions.access.isPending}
								onclick={() => actions.reject(user)}
							>
								Reject
							</Chip>
						{/if}
					</div>
				{/if}
			</SettingsRow>
			<SettingsRow
				layout="stacked"
				label="Platform role"
				labelId={roleLabelId}
				description="Admins can open the admin area and impersonate any user."
				disabledReason={selfReason}
			>
				{#snippet control(controlId, describedBy)}
					<ChipDropdown
						id={controlId}
						labelledBy={roleLabelId}
						aria-describedby={describedBy}
						fullWidth
						align="start"
						disabled={self}
						options={ROLE_OPTIONS}
						bind:value={
							() => currentRole,
							(role) => {
	if (role !== undefined && role !== currentRole) {
		actions.open('role', user);
	}
}
						}
					/>
				{/snippet}
			</SettingsRow>
			<SettingsRow layout="stacked" label="Ban" description={banInfo}>
				{#if user.banned}
					<Chip
						variant="secondary"
						size="compact"
						loading={actions.unban.isPending}
						disabledReason={selfReason}
						onclick={() => actions.unban.mutate(user)}
					>
						Unban
					</Chip>
				{:else}
					<Chip
						variant="secondary"
						size="compact"
						disabledReason={selfReason}
						onclick={() => actions.open('ban', user)}
					>
						Ban
					</Chip>
				{/if}
			</SettingsRow>
			<SettingsRow
				layout="stacked"
				label="Sessions"
				description="Ends every active session on every device."
			>
				<Chip
					variant="secondary"
					size="compact"
					disabledReason={selfReason}
					onclick={() => actions.open('revokeSessions', user)}
				>
					Sign out everywhere
				</Chip>
			</SettingsRow>
		</section>
	</PanelSection>
</div>
