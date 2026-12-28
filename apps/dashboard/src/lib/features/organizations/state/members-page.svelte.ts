/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ORGANIZATION_ROLE } from '@snapflow/organization-access';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { quietMutation } from '#lib/api/client/mutation-meta.ts';
import {
	cancelInvitationMutationOptions,
	inviteMemberMutationOptions,
	type OrganizationInvitation,
	organizationInvitationsQueryOptions,
	resendInvitationMutationOptions,
} from '#lib/api/organizations/invitations.ts';
import {
	type MemberRoles,
	splitMemberRoles,
} from '#lib/api/organizations/member-roles.ts';
import {
	leaveOrganizationMutationOptions,
	membersQueryOptions,
	type OrganizationMember,
	removeMemberMutationOptions,
	updateMemberRolesMutationOptions,
} from '#lib/api/organizations/members.ts';
import type { ResourceCreateAction } from '#lib/components/resource/resource-header.svelte';
import {
	activeSort,
	resourceListSortConfig,
	sortRows,
} from '#lib/components/resource/resource-list.ts';
import type { ResourceSortConfig } from '#lib/components/resource/resource-options.ts';
import type { ResourceSortState } from '#lib/components/resource/table/resource-table-sort.ts';
import { copyWithToast } from '#lib/components/ui/clipboard/copy-with-toast.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import { toast } from '#lib/components/ui/toast/toasts.svelte.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import EditMemberRolesModal from '#lib/features/organizations/components/members/edit-member-roles-modal.svelte';
import InviteModal from '#lib/features/organizations/components/members/invite-modal.svelte';
import MemberProjectAccessModal from '#lib/features/organizations/components/members/member-project-access-modal.svelte';
import {
	removeMemberCopy,
	revokeInvitationCopy,
} from '#lib/features/organizations/lib/member-confirm-copy.ts';
import {
	MEMBER_SORT_ACCESSORS,
	MEMBER_SORT_OPTIONS,
	matchesInvitation,
	matchesMember,
	membersSearchSchema,
} from '#lib/features/organizations/lib/members-page.ts';
import { seesAllProjects } from '#lib/features/organizations/lib/organization-permission.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import { Path } from '#lib/routing/paths.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';

const PERSONAL_REASON = "Personal organizations can't be shared";
const NO_INVITE_PERMISSION_REASON = 'Needs the Admin or Owner role';
const ACCESS_OPTIONS = { size: ModalSize.Lg } as const;

interface MemberInvite {
	email: string;
	roles: MemberRoles;
}

export class MembersPage {
	readonly #auth = getAuth();
	readonly #permission = getOrganizationPermission();
	readonly #organizationId = $derived(this.#auth.activeOrganizationId ?? '');
	readonly #invite = createMutation(() =>
		quietMutation(inviteMemberMutationOptions(this.#organizationId))
	);

	readonly search = new SearchParams(membersSearchSchema).text('search');
	readonly membersQuery = createQuery(() =>
		membersQueryOptions(this.#organizationId)
	);
	readonly updateRolesMutation = createMutation(() =>
		updateMemberRolesMutationOptions(this.#organizationId)
	);
	readonly removeMutation = createMutation(() =>
		removeMemberMutationOptions(this.#organizationId)
	);
	readonly leaveMutation = createMutation(() => ({
		...leaveOrganizationMutationOptions(this.#organizationId),
		onSuccess: async () => {
			await this.#auth.openPersonalOrganization();
			toast.success('You left the organization');
			await goto(resolve(Path.HOME));
		},
	}));
	readonly cancelMutation = createMutation(() =>
		cancelInvitationMutationOptions(this.#organizationId)
	);
	readonly resendMutation = createMutation(() =>
		resendInvitationMutationOptions(this.#organizationId)
	);

	readonly currentUserId = $derived(this.#auth.user?.id);
	readonly organizationName = $derived(this.#auth.activeOrganization?.name);
	readonly personal = $derived(
		this.#auth.activeOrganization?.personal === true
	);
	readonly canUpdate = $derived(
		this.#permission.can({ member: ['update'] }) && !this.personal
	);
	readonly canRemove = $derived(
		this.#permission.can({ member: ['delete'] }) && !this.personal
	);
	readonly #canCreateInvitation = $derived(
		this.#permission.can({ invitation: ['create'] })
	);
	readonly canInvite = $derived(this.#canCreateInvitation && !this.personal);
	readonly invitationsQuery = createQuery(() => ({
		...organizationInvitationsQueryOptions(this.#organizationId),
		enabled: this.canInvite,
	}));
	readonly canCancel = $derived(
		this.#permission.can({ invitation: ['cancel'] })
	);
	readonly canReadRoles = $derived(this.#permission.can({ ac: ['read'] }));
	readonly canViewAudit = $derived(
		this.#permission.can({ audit_logs: ['read'] })
	);
	readonly #members = $derived(this.membersQuery.data ?? []);
	readonly #invitations = $derived(this.invitationsQuery.data ?? []);
	#sort = $state.raw<ResourceSortState | null>(null);
	readonly sortConfig: ResourceSortConfig = $derived(
		resourceListSortConfig(
			MEMBER_SORT_OPTIONS,
			this.#sort,
			(column, direction) => {
				this.#sort = activeSort(column, direction);
			}
		)
	);
	readonly visibleMembers = $derived(
		sortRows(
			this.#members.filter((member) =>
				matchesMember(member, this.search.value)
			),
			this.#sort,
			MEMBER_SORT_ACCESSORS
		)
	);
	readonly visibleInvitations = $derived(
		this.#invitations.filter((invitation) =>
			matchesInvitation(invitation, this.search.value)
		)
	);
	readonly #inviteDisabledReason = $derived.by(() => {
		if (this.personal) return PERSONAL_REASON;
		if (!this.#canCreateInvitation) return NO_INVITE_PERMISSION_REASON;
		return undefined;
	});
	readonly create: ResourceCreateAction = $derived({
		label: 'Invite',
		disabled: !this.canInvite,
		disabledReason: this.#inviteDisabledReason,
		onSelect: () => this.openInvite(),
	});

	managesProjectAccess = (roles: MemberRoles): boolean =>
		this.canUpdate && !seesAllProjects(roles.baseRole);

	editableMember = (roles: MemberRoles): boolean =>
		this.canUpdate &&
		(this.#permission.isOwner || roles.baseRole !== ORGANIZATION_ROLE.OWNER);

	copyEmail = (email: string): void => {
		void copyWithToast(email, 'email address');
	};

	openInvite = (): void => {
		void modals.open(InviteModal, {
			canInvite: this.canInvite,
			onInvite: (input: MemberInvite) => this.#invite.mutateAsync(input),
		});
	};

	openEdit = (member: OrganizationMember): void => {
		void modals.open(EditMemberRolesModal, {
			email: member.user.email,
			initialRoles: splitMemberRoles(member.role),
			onSave: (roles: MemberRoles) =>
				this.updateRolesMutation.mutateAsync({ member, roles }),
		});
	};

	openAccess = (member: OrganizationMember): void => {
		void modals.open(MemberProjectAccessModal, { member }, ACCESS_OPTIONS);
	};

	resendInvitation = (invitation: OrganizationInvitation): void => {
		this.resendMutation.mutate(invitation);
	};

	requestRemove = (member: OrganizationMember): void => {
		void confirm({
			...removeMemberCopy(member),
			tone: ConfirmTone.Danger,
			action: () => this.removeMutation.mutateAsync(member),
		});
	};

	requestLeave = (): void => {
		void confirm({
			title: 'Leave organization',
			text: [
				'You lose access to every resource in ',
				{ text: this.organizationName ?? 'this organization', bold: true },
				'. ',
				{ text: 'Only an admin can invite you back.', error: true },
			],
			confirmLabel: 'Leave organization',
			tone: ConfirmTone.Danger,
			action: () => this.leaveMutation.mutateAsync(),
		});
	};

	requestRevoke = (invitation: OrganizationInvitation): void => {
		void confirm({
			...revokeInvitationCopy(invitation),
			tone: ConfirmTone.Danger,
			action: () => this.cancelMutation.mutateAsync(invitation),
		});
	};
}
