<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const KEYS_DESCRIPTION =
	'Each approved member signs team wallet transactions with their own passkey.';
const NO_KEY_DESCRIPTION =
	'Request a key so a team admin can let your passkey sign for the team wallet.';
const PENDING_DESCRIPTION =
	'Your key is waiting for a team admin to approve it.';
</script>

<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import KeyRound from '@lucide/svelte/icons/key-round';
import Plus from '@lucide/svelte/icons/plus';
import { TeamWalletOwnerStatus } from '@snapflow/api-client';
import Trash from '#lib/components/icons/trash.svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import SettingsResourceRow from '#lib/components/settings/settings-resource-row.svelte';
import SettingsSection from '#lib/components/settings/settings-section.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import SettingsGroupCell from '#lib/features/organizations/components/settings/settings-group-cell.svelte';
import { OWNER_STATUS_BADGES } from '#lib/features/wallet/lib/wallet-status.ts';
import {
	MemberKeyState,
	type TeamWalletState,
} from '#lib/features/wallet/state/team-wallet.svelte.ts';
import {
	type TeamWalletOwnerRow,
	TeamWalletOwners,
} from '#lib/features/wallet/state/team-wallet-owners.svelte.ts';

interface TeamWalletOwnersSectionProps {
	wallet: TeamWalletState;
	canManageKeys: boolean;
}

let { wallet, canManageKeys }: TeamWalletOwnersSectionProps = $props();

const owners = new TeamWalletOwners(() => wallet);
const removalRequired = $derived(
	canManageKeys && wallet.wallet?.keyRemovalRequired === true
);
const description = $derived.by(() => {
	if (wallet.keyState === MemberKeyState.None) return NO_KEY_DESCRIPTION;
	if (wallet.keyState === MemberKeyState.Pending) return PENDING_DESCRIPTION;
	return KEYS_DESCRIPTION;
});

function actionsFor(row: TeamWalletOwnerRow): ResourceRowAction[] {
	const { owner } = row;
	return [
		{
			label: 'Approve key',
			icon: Check,
			visible:
				canManageKeys && owner.status === TeamWalletOwnerStatus.PendingAdd,
			disabledReason: owners.approveReason(),
			onSelect: () => owners.apply(owner),
		},
		{
			label: 'Remove key',
			icon: Trash,
			destructive: true,
			visible:
				canManageKeys &&
				(owner.status === TeamWalletOwnerStatus.Active ||
					owner.status === TeamWalletOwnerStatus.PendingRemoval),
			disabledReason: owners.removeReason(owner),
			onSelect: () => owners.apply(owner),
		},
	];
}
</script>

{#if removalRequired}
	<Notice
		tone="error"
		title="A member who left still has a key"
		info="Snapflow no longer relays their signatures, but the key stays on the wallet until a team admin removes it."
	/>
{/if}
<SettingsSection title="Member keys" {description}>
	{#each owners.rows as row (row.owner.id)}
		{const status = $derived(OWNER_STATUS_BADGES[row.owner.status])}
		<SettingsResourceRow
			title={row.name}
			meta={row.detail}
			icon={KeyRound}
			actionsLabel={`${row.name} key actions`}
			actions={actionsFor(row)}
		>
			{#snippet badge()}
				<Badge size="sm" variant={status.variant}>{status.label}</Badge>
			{/snippet}
		</SettingsResourceRow>
	{:else}
		<SettingsGroupCell tone="muted">No member keys yet.</SettingsGroupCell>
	{/each}
	{#if wallet.keyState === MemberKeyState.None}
		<SettingsGroupCell>
			<Chip
				variant="secondary"
				size="compact"
				leftIcon={Plus}
				loading={wallet.requesting}
				disabled={!wallet.passkeysLoaded || wallet.requesting}
				onclick={wallet.requestKey}
			>
				Request a key
			</Chip>
		</SettingsGroupCell>
	{/if}
</SettingsSection>
