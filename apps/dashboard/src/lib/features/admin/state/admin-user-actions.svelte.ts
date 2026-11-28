/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import Ban from '@lucide/svelte/icons/ban';
import CircleCheck from '@lucide/svelte/icons/circle-check';
import CircleX from '@lucide/svelte/icons/circle-x';
import Copy from '@lucide/svelte/icons/copy';
import FileLock from '@lucide/svelte/icons/file-lock';
import LogOut from '@lucide/svelte/icons/log-out';
import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
import ShieldCheck from '@lucide/svelte/icons/shield-check';
import ShieldOff from '@lucide/svelte/icons/shield-off';
import VenetianMask from '@lucide/svelte/icons/venetian-mask';
import {
	type AdminUser,
	UserAccessDecision,
	UserAccessStatus,
} from '@snapflow/api-client';
import { createMutation } from '@tanstack/svelte-query';
import {
	type AdminUserBan,
	approveWaitlistMutationOptions,
	banUserMutationOptions,
	impersonateUserMutationOptions,
	removeUserMutationOptions,
	revokeUserSessionsMutationOptions,
	setRestrictedEvidenceAccessMutationOptions,
	setUserAccessMutationOptions,
	setUserRoleMutationOptions,
	unbanUserMutationOptions,
} from '#lib/api/admin/users.ts';
import { AUTH_ROLE, hasAuthRole } from '#lib/api/auth/role.ts';
import Trash from '#lib/components/icons/trash.svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { copyId } from '#lib/features/admin/lib/admin-list.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import { Path } from '#lib/routing/paths.ts';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';

export type AdminUserDialogKind = 'ban' | 'role' | 'revokeSessions' | 'remove';

export interface AdminUserDialog {
	kind: AdminUserDialogKind;
	user: AdminUser;
}

export function isAdminUser(user: AdminUser): boolean {
	return hasAuthRole(user.role, AUTH_ROLE.ADMIN);
}

export function canApproveAccess(user: AdminUser): boolean {
	return user.accessStatus !== UserAccessStatus.Approved;
}

export function canRejectAccess(user: AdminUser): boolean {
	return user.accessStatus === UserAccessStatus.Pending;
}

export function secondFactorLabel(user: AdminUser): string {
	if (user.twoFactorEnabled && user.passkeyRegistered)
		return 'TOTP and passkey';
	if (user.twoFactorEnabled) return 'TOTP';
	if (user.passkeyRegistered) return 'Passkey';
	return 'None';
}

export class AdminUserActions {
	readonly #auth = getAuth();
	readonly #onRemoved: (user: AdminUser) => void;
	dialog = $state.raw<AdminUserDialog | null>(null);
	impersonatingId = $state<string | null>(null);
	waitlistOpen = $state(false);

	readonly setRole = createMutation(() => setUserRoleMutationOptions());
	readonly ban = createMutation(() => banUserMutationOptions());
	readonly unban = createMutation(() => unbanUserMutationOptions());
	readonly revokeSessions = createMutation(() =>
		revokeUserSessionsMutationOptions()
	);
	readonly remove = createMutation(() => removeUserMutationOptions());
	readonly restrictedEvidence = createMutation(() =>
		setRestrictedEvidenceAccessMutationOptions()
	);
	readonly access = createMutation(() => setUserAccessMutationOptions());
	readonly approveWaitlist = createMutation(() =>
		approveWaitlistMutationOptions()
	);
	readonly impersonate = createMutation(() => ({
		...impersonateUserMutationOptions(),
		onSuccess: async () => {
			await this.#auth.refetch();
			await goto(resolve(Path.SANDBOXES), { replace: true });
		},
		onSettled: () => {
			this.impersonatingId = null;
		},
	}));

	constructor(onRemoved: (user: AdminUser) => void) {
		this.#onRemoved = onRemoved;
	}

	isSelf = (user: AdminUser): boolean => user.id === this.#auth.user?.id;

	open = (kind: AdminUserDialogKind, user: AdminUser): void => {
		this.dialog = { kind, user };
	};

	close = (): void => {
		this.dialog = null;
	};

	approve = (user: AdminUser): void => {
		this.access.mutate({ users: [user], status: UserAccessDecision.Approved });
	};

	reject = (user: AdminUser): void => {
		this.access.mutate({ users: [user], status: UserAccessDecision.Rejected });
	};

	confirmApproveWaitlist = (count: number): Promise<unknown> =>
		this.approveWaitlist.mutateAsync(count, {
			onSuccess: () => {
				this.waitlistOpen = false;
			},
		});

	startImpersonation = (user: AdminUser): void => {
		if (this.impersonatingId !== null) return;
		this.impersonatingId = user.id;
		this.impersonate.mutate(user);
	};

	confirmRole = (): void => {
		const dialog = this.dialog;
		if (dialog?.kind !== 'role') return;
		this.setRole.mutate(
			{
				user: dialog.user,
				role: isAdminUser(dialog.user) ? AUTH_ROLE.USER : AUTH_ROLE.ADMIN,
			},
			{ onSuccess: this.close }
		);
	};

	confirmBan = (ban: AdminUserBan): Promise<unknown> =>
		this.ban.mutateAsync(ban, { onSuccess: this.close });

	confirmRevokeSessions = (): void => {
		const dialog = this.dialog;
		if (dialog?.kind !== 'revokeSessions') return;
		this.revokeSessions.mutate(dialog.user, { onSuccess: this.close });
	};

	confirmRemove = (): void => {
		const dialog = this.dialog;
		if (dialog?.kind !== 'remove') return;
		const removed = dialog.user;
		this.remove.mutate(removed, {
			onSuccess: () => {
				this.close();
				this.#onRemoved(removed);
			},
		});
	};

	rowActions = (user: AdminUser): ResourceRowAction[] => {
		const self = this.isSelf(user);
		const admin = isAdminUser(user);
		return [
			{
				icon: CircleCheck,
				label: 'Approve',
				onSelect: () => this.approve(user),
				disabled: this.access.isPending,
				visible: canApproveAccess(user),
			},
			{
				icon: CircleX,
				label: 'Reject',
				onSelect: () => this.reject(user),
				disabled: this.access.isPending,
				visible: canRejectAccess(user),
			},
			{
				icon: VenetianMask,
				label: 'Impersonate',
				onSelect: () => this.startImpersonation(user),
				disabled: this.impersonatingId !== null,
				visible: !self,
			},
			{
				icon: admin ? ShieldOff : ShieldCheck,
				label: admin ? 'Demote' : 'Promote',
				onSelect: () => this.open('role', user),
				visible: !self,
			},
			{
				icon: FileLock,
				label: user.restrictedEvidenceAccess
					? 'Revoke restricted evidence access'
					: 'Grant restricted evidence access',
				onSelect: () =>
					this.restrictedEvidence.mutate({
						user,
						granted: !user.restrictedEvidenceAccess,
					}),
				disabled: this.restrictedEvidence.isPending,
				visible: !self && (admin || user.restrictedEvidenceAccess),
			},
			{
				icon: LogOut,
				label: 'Sign out everywhere',
				onSelect: () => this.open('revokeSessions', user),
				visible: !self,
			},
			user.banned
				? {
						icon: RotateCcw,
						label: 'Unban',
						onSelect: () => this.unban.mutate(user),
						disabled: this.unban.isPending,
						visible: !self,
					}
				: {
						icon: Ban,
						label: 'Ban',
						onSelect: () => this.open('ban', user),
						visible: !self,
					},
			{ icon: Copy, label: 'Copy ID', onSelect: () => copyId(user.id) },
			{
				icon: Trash,
				label: 'Delete',
				onSelect: () => this.open('remove', user),
				separated: true,
				visible: !self,
			},
		];
	};
}
