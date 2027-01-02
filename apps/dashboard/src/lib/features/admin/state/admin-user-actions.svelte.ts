/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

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
	reinstateAccountContractMutationOptions,
	removeUserMutationOptions,
	revokeUserSessionsMutationOptions,
	setRestrictedEvidenceAccessMutationOptions,
	setUserAccessMutationOptions,
	setUserRoleMutationOptions,
	unbanUserMutationOptions,
} from '#lib/api/admin/users.ts';
import { AUTH_ROLE, hasAuthRole } from '#lib/api/auth/role.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import ApproveWaitlistModal from '#lib/features/admin/components/users/approve-waitlist-modal.svelte';
import BanUserModal from '#lib/features/admin/components/users/ban-user-modal.svelte';
import { copyId } from '#lib/features/admin/lib/lists/admin-list.ts';
import { contractEnded } from '#lib/features/admin/lib/lists/users-list.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import { Path } from '#lib/routing/paths.ts';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import Ban from '~icons/keyline-icons/ban-two-tone';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import CircleCheck from '~icons/keyline-icons/circle-check-two-tone';
import CircleX from '~icons/keyline-icons/circle-x-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';
import FileLock from '~icons/keyline-icons/file-lock-two-tone';
import HatGlasses from '~icons/keyline-icons/hat-glasses-two-tone';
import LogOut from '~icons/keyline-icons/log-out-two-tone';
import RotateCcw from '~icons/keyline-icons/rotate-ccw-two-tone';
import ShieldCheck from '~icons/keyline-icons/shield-check-two-tone';
import ShieldOff from '~icons/keyline-icons/shield-off-two-tone';
import Undo from '~icons/keyline-icons/undo-two-tone';

export type AdminUserDialogKind = 'ban' | 'role' | 'revokeSessions' | 'remove';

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
	impersonatingId = $state<string | null>(null);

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
	readonly reinstateContract = createMutation(() =>
		reinstateAccountContractMutationOptions()
	);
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
		switch (kind) {
			case 'ban':
				this.#openBan(user);
				return;
			case 'role':
				this.#confirmRole(user);
				return;
			case 'revokeSessions':
				this.#confirmRevokeSessions(user);
				return;
			case 'remove':
				this.#confirmRemove(user);
				return;
		}
	};

	openWaitlistApproval = (pending: number): void => {
		void modals.open(ApproveWaitlistModal, {
			pending,
			onApprove: (count: number) => this.approveWaitlist.mutateAsync(count),
		});
	};

	approve = (user: AdminUser): void => {
		this.access.mutate({ users: [user], status: UserAccessDecision.Approved });
	};

	reject = (user: AdminUser): void => {
		this.access.mutate({ users: [user], status: UserAccessDecision.Rejected });
	};

	startImpersonation = (user: AdminUser): void => {
		if (this.impersonatingId !== null) return;
		this.impersonatingId = user.id;
		this.impersonate.mutate(user);
	};

	#openBan(user: AdminUser): void {
		void modals.open(BanUserModal, {
			user,
			onBan: (ban: AdminUserBan) => this.ban.mutateAsync(ban),
		});
	}

	#confirmRole(user: AdminUser): void {
		const demoting = isAdminUser(user);
		void confirm({
			title: demoting ? 'Demote user' : 'Promote user',
			text: [
				demoting ? 'Demoting ' : 'Promoting ',
				{ text: user.email, bold: true },
				' ',
				demoting
					? { text: 'revokes their platform admin access.', error: true }
					: 'grants full platform admin access, including impersonating any user.',
			],
			confirmLabel: demoting ? 'Demote user' : 'Promote user',
			tone: demoting ? ConfirmTone.Danger : ConfirmTone.Default,
			action: () =>
				this.setRole.mutateAsync({
					user,
					role: demoting ? AUTH_ROLE.USER : AUTH_ROLE.ADMIN,
				}),
		});
	}

	#confirmRevokeSessions(user: AdminUser): void {
		void confirm({
			title: 'Sign out everywhere',
			text: [
				'Signing out ',
				{ text: user.email, bold: true },
				' ',
				{ text: 'ends every active session immediately.', error: true },
			],
			confirmLabel: 'Sign out everywhere',
			tone: ConfirmTone.Danger,
			action: () => this.revokeSessions.mutateAsync(user),
		});
	}

	confirmReinstateContract = (user: AdminUser): void => {
		void confirm({
			title: 'Reinstate ended contract',
			text: [
				'This takes back the end of the contract with ',
				{ text: user.email, bold: true },
				'. The account is not removed, and the organizations it owns alone are no longer suspended for the ended contract.',
			],
			confirmLabel: 'Reinstate contract',
			action: () => this.reinstateContract.mutateAsync(user),
		});
	};

	#confirmRemove(user: AdminUser): void {
		void confirm({
			title: 'Delete user',
			text: [
				'Are you sure you want to delete ',
				{ text: user.email, bold: true },
				'? ',
				{
					text: 'Their account and sessions are permanently removed.',
					error: true,
				},
			],
			confirmLabel: 'Delete user',
			tone: ConfirmTone.Danger,
			friction: { typeName: user.email },
			action: async () => {
				await this.remove.mutateAsync(user);
				this.#onRemoved(user);
			},
		});
	}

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
				icon: HatGlasses,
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
			{
				icon: Undo,
				label: 'Reinstate ended contract',
				onSelect: () => this.confirmReinstateContract(user),
				visible: !self && contractEnded(user),
			},
			{ icon: Copy, label: 'Copy ID', onSelect: () => copyId(user.id) },
			{
				icon: Bin2,
				label: 'Delete',
				onSelect: () => this.open('remove', user),
				separated: true,
				visible: !self,
			},
		];
	};
}
