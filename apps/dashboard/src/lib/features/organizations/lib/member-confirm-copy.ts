/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { OrganizationInvitation } from '#lib/api/organizations/invitations.ts';
import type { OrganizationMember } from '#lib/api/organizations/members.ts';
import type { OrganizationCustomRole } from '#lib/api/organizations/roles.ts';
import type { ConfirmCopy } from '#lib/components/ui/modal/confirm.ts';

export function removeMemberCopy(member: OrganizationMember): ConfirmCopy {
	return {
		title: 'Remove member',
		text: [
			{ text: member.user.email, bold: true },
			' loses access to this organization immediately.',
		],
		confirmLabel: 'Remove member',
	};
}

export function revokeInvitationCopy(
	invitation: OrganizationInvitation
): ConfirmCopy {
	return {
		title: 'Revoke invitation',
		text: [
			{ text: invitation.email, bold: true },
			' can no longer join with this invitation.',
		],
		confirmLabel: 'Revoke invitation',
	};
}

export function deleteRoleCopy(role: OrganizationCustomRole): ConfirmCopy {
	return {
		title: 'Delete role',
		text: [
			'Deleting ',
			{ text: role.role, bold: true },
			" fails while members still hold it. Reassign them first. This can't be undone.",
		],
		confirmLabel: 'Delete role',
	};
}
