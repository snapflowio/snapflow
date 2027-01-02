<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const SSH_DISABLED_REASONS = {
	permission: 'You need sandbox write access to manage SSH',
	stateChange: 'Wait for the current sandbox action to finish',
	notRunning: 'Start the sandbox to create SSH access',
} as const;
</script>

<script lang="ts">
import type { SshAccessGrant } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	revokeSshAccessGrantMutationOptions,
	revokeSshAccessMutationOptions,
	sshAccessGrantsQueryOptions,
} from '#lib/api/sandboxes/ssh-access.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import QueryFeedbackState from '#lib/components/feedback/query-feedback-state.svelte';
import RefreshNotice from '#lib/components/feedback/refresh-notice.svelte';
import SettingsResourceRow from '#lib/components/settings/settings-resource-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import SandboxPageFrame from '#lib/features/sandboxes/components/sandbox-page-frame.svelte';
import { SandboxPage } from '#lib/features/sandboxes/lib/sandbox-routes.ts';
import { isSandboxInteractive } from '#lib/features/sandboxes/lib/sandbox-state.ts';
import { getSandboxDetail } from '#lib/features/sandboxes/state/sandbox-detail.svelte.ts';
import { formatDateTime } from '#lib/utils/format.ts';
import KeyRound from '~icons/keyline-icons/key-round-two-tone';
import Plus from '~icons/keyline-icons/plus-two-tone';
import CreateSshAccessModal from './create-ssh-access-modal.svelte';

const detail = getSandboxDetail();
const createDisabledReason = $derived.by(() => {
	if (!detail.canWrite) return SSH_DISABLED_REASONS.permission;
	if (detail.pending) return SSH_DISABLED_REASONS.stateChange;
	if (!isSandboxInteractive(detail.sandbox))
		return SSH_DISABLED_REASONS.notRunning;
	return null;
});

const grantsQuery = createQuery(() => ({
	...sshAccessGrantsQueryOptions(detail.sandbox.id),
	enabled: detail.canWrite,
}));
const grants = $derived(grantsQuery.data ?? []);
const revokeAllMutation = createMutation(() =>
	revokeSshAccessMutationOptions(detail.sandbox.id)
);
const revokeGrantMutation = createMutation(() =>
	revokeSshAccessGrantMutationOptions(detail.sandbox.id)
);

function grantOrigin({ createdAt, createdBy }: SshAccessGrant): string {
	const created = `Created ${formatDateTime(createdAt)} by ${createdBy.name}`;
	return createdBy.credentialType === 'api-key'
		? `${created} with an API key`
		: created;
}

function openCreate(): void {
	void modals.open(
		CreateSshAccessModal,
		{ sandboxId: detail.sandbox.id },
		{ size: ModalSize.Sheet }
	);
}

function revokeAll(): Promise<boolean> {
	return confirm({
		title: 'Revoke all SSH access',
		text: 'Every active SSH command for this sandbox stops working immediately.',
		confirmLabel: 'Revoke all SSH access',
		tone: ConfirmTone.Danger,
		action: () =>
			revokeAllMutation.mutateAsync({
				path: { sandboxIdOrName: detail.sandbox.id },
			}),
	});
}

function revokeGrant(grant: SshAccessGrant): Promise<boolean> {
	return confirm({
		title: 'Revoke SSH access',
		text: [
			'The SSH command that expires ',
			{ text: formatDateTime(grant.expiresAt), bold: true },
			' stops working immediately.',
		],
		confirmLabel: 'Revoke SSH access',
		tone: ConfirmTone.Danger,
		action: () =>
			revokeGrantMutation.mutateAsync({
				path: { sandboxIdOrName: detail.sandbox.id, accessId: grant.id },
			}),
	});
}
</script>

{#snippet sshActions()}
	{#if grants.length > 1}
		<Chip
			size="compact"
			disabled={!detail.canWrite}
			onclick={() => void revokeAll()}
		>
			Revoke all
		</Chip>
	{/if}
	<Chip
		size="compact"
		variant="primary"
		leftIcon={Plus}
		disabled={createDisabledReason !== null}
		disabledReason={createDisabledReason ?? undefined}
		onclick={openCreate}
	>
		Create temporary access
	</Chip>
{/snippet}

<SandboxPageFrame page={SandboxPage.SshAccess} actions={sshActions}>
	{#if grants.length > 0}
		<SectionCard>
			{#if grantsQuery.isRefetchError}
				<RefreshNotice
					retrying={grantsQuery.isFetching}
					onRetry={grantsQuery.refetch}
				/>
			{/if}
			{#each grants as grant (grant.id)}
				<SettingsResourceRow
					icon={KeyRound}
					title={`Expires ${formatDateTime(grant.expiresAt)}`}
					meta={grantOrigin(grant)}
				>
					{#snippet trailing()}
						<Chip
							size="compact"
							aria-label={`Revoke the access that expires ${formatDateTime(grant.expiresAt)}`}
							disabled={!detail.canWrite}
							onclick={() => void revokeGrant(grant)}
						>
							Revoke
						</Chip>
					{/snippet}
				</SettingsResourceRow>
			{/each}
		</SectionCard>
	{:else if detail.canWrite && grantsQuery.data === undefined}
		<QueryFeedbackState
			query={grantsQuery}
			errorMessage="Couldn't load the SSH access"
			loadingMessage="Loading the SSH access"
		/>
	{:else}
		<EmptyState
			icon={KeyRound}
			title="No active access"
			description="Create temporary access to connect with your own SSH client."
		/>
	{/if}
</SandboxPageFrame>
