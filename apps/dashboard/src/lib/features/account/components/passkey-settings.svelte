<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const META_SEPARATOR = ' · ';
const SYNCED_LABEL = 'Synced';
const UNSUPPORTED_REASON = "This browser doesn't support passkeys";
const LAST_WALLET_KEY_REASON =
	'Last key on the team wallet. A team admin must approve another member key first';
</script>

<script lang="ts">
import type { Passkey } from '@better-auth/passkey/client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	deletePasskeyMutationOptions,
	passkeysQueryOptions,
} from '#lib/api/account/passkeys.ts';
import { teamWalletQueryOptions } from '#lib/api/settlement/team-wallet-queries.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import QueryView from '#lib/components/feedback/query-view.svelte';
import { formatRelativeTime } from '#lib/components/resource/table/time-cell.ts';
import SettingsResourceRow from '#lib/components/settings/settings-resource-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import Skeleton, {
	SKELETON_SECTION_ROWS,
} from '#lib/components/ui/skeleton/skeleton.svelte';
import AddPasskeyModal from '#lib/features/account/components/add-passkey-modal.svelte';
import RenamePasskeyModal from '#lib/features/account/components/rename-passkey-modal.svelte';
import { passkeyLabel } from '#lib/features/account/state/passkey-label.svelte.ts';
import { supportsPasskeys } from '#lib/features/auth/lib/sign-in/passkey-support.ts';
import SettingsGroupCell from '#lib/features/organizations/components/settings/settings-group-cell.svelte';
import { lastActiveKey } from '#lib/features/wallet/lib/wallet-signer.ts';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import KeyRound from '~icons/keyline-icons/key-round-two-tone';
import Pen from '~icons/keyline-icons/pen-two-tone';
import Plus from '~icons/keyline-icons/plus-two-tone';

const passkeysQuery = createQuery(() => passkeysQueryOptions());
const removePasskey = createMutation(() => deletePasskeyMutationOptions());
const wallet = createQuery(() => teamWalletQueryOptions());
const passkeysSupported = supportsPasskeys();
const passkeys = $derived(passkeysQuery.data ?? []);

function passkeyMeta(passkey: Passkey): string {
	const parts = [`Added ${formatRelativeTime(passkey.createdAt)}`];
	if (passkey.backedUp) parts.push(SYNCED_LABEL);
	return parts.join(META_SEPARATOR);
}

function openAdd(): void {
	void modals.open(AddPasskeyModal, { createsWallet: wallet.data === null });
}

function walletLocked(id: string): boolean {
	return Boolean(wallet.data && lastActiveKey(wallet.data, id));
}

function requestRemove(id: string, name: string): void {
	void confirm({
		title: 'Remove passkey',
		text: [
			{ text: name, bold: true },
			' can no longer sign in to your account.',
		],
		confirmLabel: 'Remove passkey',
		tone: ConfirmTone.Danger,
		action: () => removePasskey.mutateAsync(id),
	});
}
</script>

<SectionCard title="Passkeys">
	<QueryView
		query={passkeysQuery}
		errorMessage="Couldn't load passkeys"
		variant="inline"
	>
		{#snippet pending()}
			<SettingsGroupCell>
				<Skeleton class="h-10" repeat={SKELETON_SECTION_ROWS} fade />
			</SettingsGroupCell>
		{/snippet}
		{#each passkeys as passkey (passkey.id)}
			{const name = $derived(passkeyLabel(passkey))}
			<SettingsResourceRow
				title={name}
				meta={passkeyMeta(passkey)}
				icon={KeyRound}
				actionsLabel={`${name} actions`}
				actions={[
					{
						icon: Pen,
						label: 'Rename',
						onSelect: () =>
							void modals.open(RenamePasskeyModal, { id: passkey.id, name }),
					},
					{
						icon: Bin2,
						label: 'Remove',
						destructive: true,
						disabled:
							walletLocked(passkey.id) ||
							(removePasskey.isPending &&
								removePasskey.variables === passkey.id),
						disabledReason: walletLocked(passkey.id)
							? LAST_WALLET_KEY_REASON
							: undefined,
						onSelect: () => requestRemove(passkey.id, name),
					},
				]}
			/>
		{:else}
			<SettingsGroupCell tone="muted">
				You don't have any passkeys yet.
			</SettingsGroupCell>
		{/each}
		<SettingsGroupCell>
			<Chip
				variant="secondary"
				size="compact"
				leftIcon={Plus}
				onclick={openAdd}
				disabledReason={passkeysSupported ? undefined : UNSUPPORTED_REASON}
			>
				Add passkey
			</Chip>
		</SettingsGroupCell>
	</QueryView>
</SectionCard>
