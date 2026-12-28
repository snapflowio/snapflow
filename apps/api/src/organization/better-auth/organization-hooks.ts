/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { getCurrentAuthEndpointContext } from '@better-auth/core/context';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import {
	parseOrganizationRoles,
	RESERVED_ORGANIZATION_SLUG_PREFIXES,
} from '@snapflow/organization-access';
import {
	organizationNameSchema,
	organizationSlugSchema,
} from '@snapflow/schemas/auth/constants/identity.constants';
import { APIError } from 'better-auth/api';
import type { OrganizationOptions } from 'better-auth/plugins/organization';
import { parseIdentityField } from '../../auth/utils/identity-field.util';
import { MEMBER_BASE_ROLE_COUNT } from '../constants/organization.constants';
import { ORGANIZATION_ERROR } from '../constants/organization-errors.constants';
import { OrganizationEvents } from '../constants/organization-events.constants';
import type { Organization } from '../entities/organization.entity';
import { OrganizationCreatedEvent } from '../events/organization-created.event';
import { OrganizationMembershipChangedEvent } from '../events/organization-membership-changed.event';
import type { OrganizationService } from '../services/organization.service';
import type { OrganizationDefaultsService } from '../services/organization-defaults.service';
import { countBaseRoles } from '../utils/organization-permissions.util';
import { isSuspensionActive } from '../utils/organization-suspension.util';
import { softDeleteOrganization } from './organization-deletion';
import { assertRoleWithinOwn } from './role-assignment';

type OrganizationHooks = NonNullable<OrganizationOptions['organizationHooks']>;

export interface OrganizationHookDependencies {
	organizations: Pick<
		OrganizationService,
		'findOne' | 'findMembership' | 'releaseOverCreationLimit'
	>;
	organizationDefaults: Pick<OrganizationDefaultsService, 'initializeById'>;
	eventEmitter: EventEmitter2;
}

export async function loadOrganization(
	organizations: OrganizationHookDependencies['organizations'],
	organizationId: string
): Promise<Organization> {
	const organization = await organizations.findOne(organizationId);
	if (organization) return organization;
	throw APIError.from('NOT_FOUND', ORGANIZATION_ERROR.ORGANIZATION_NOT_FOUND);
}

function assertSingleBaseRole(role: string): void {
	if (countBaseRoles(parseOrganizationRoles(role)) === MEMBER_BASE_ROLE_COUNT)
		return;
	throw APIError.from('BAD_REQUEST', ORGANIZATION_ERROR.BASE_ROLE_REQUIRED);
}

export function assertNotPersonal(
	organization: Pick<Organization, 'personal'>,
	error: (typeof ORGANIZATION_ERROR)[keyof typeof ORGANIZATION_ERROR]
): void {
	if (organization.personal) throw APIError.from('FORBIDDEN', error);
}

function assertNotSuspended(
	organization: Pick<Organization, 'suspended' | 'suspendedUntil'>
): void {
	if (!isSuspensionActive(organization)) return;
	throw APIError.from('FORBIDDEN', ORGANIZATION_ERROR.ORGANIZATION_SUSPENDED);
}

function assertSlugNotReserved(slug: string | undefined): void {
	if (
		!slug ||
		!RESERVED_ORGANIZATION_SLUG_PREFIXES.some((prefix) =>
			slug.startsWith(prefix)
		)
	) {
		return;
	}
	throw APIError.from(
		'BAD_REQUEST',
		ORGANIZATION_ERROR.ORGANIZATION_SLUG_RESERVED
	);
}

function validIdentity({ name, slug }: { name?: unknown; slug?: unknown }): {
	name?: string;
	slug?: string;
} {
	return {
		...(name === undefined
			? {}
			: {
					name: parseIdentityField(
						organizationNameSchema,
						name,
						ORGANIZATION_ERROR.ORGANIZATION_NAME_INVALID
					),
				}),
		...(slug === undefined
			? {}
			: {
					slug: parseIdentityField(
						organizationSlugSchema,
						slug,
						ORGANIZATION_ERROR.ORGANIZATION_SLUG_INVALID
					),
				}),
	};
}

export function createOrganizationHooks(
	dependencies: OrganizationHookDependencies,
	accessOptions: OrganizationOptions
): OrganizationHooks {
	const { organizations, organizationDefaults, eventEmitter } = dependencies;
	const emitMembershipChanged = async (
		organizationId: string,
		userId: string
	): Promise<void> => {
		await eventEmitter.emitAsync(
			OrganizationEvents.MEMBERSHIP_CHANGED,
			new OrganizationMembershipChangedEvent(organizationId, userId)
		);
	};

	const assertAssignable = (
		organizationId: string,
		role: string
	): Promise<void> =>
		assertRoleWithinOwn(organizations, accessOptions, organizationId, role);
	const assertManageable = (
		organizationId: string,
		{ role }: { role: string }
	): Promise<void> =>
		assertRoleWithinOwn(
			organizations,
			accessOptions,
			organizationId,
			role,
			ORGANIZATION_ERROR.MEMBER_ABOVE_OWN_PERMISSIONS
		);

	return {
		beforeCreateOrganization: async ({ organization, user }) => {
			const identity = validIdentity(organization);
			assertSlugNotReserved(identity.slug);
			return { data: { ...organization, ...identity, createdBy: user.id } };
		},
		afterCreateOrganization: async ({ organization, user }) => {
			const released = await organizations.releaseOverCreationLimit(
				user.id,
				() =>
					softDeleteOrganization(
						getCurrentAuthEndpointContext().context,
						eventEmitter,
						organization.id
					)
			);
			if (released) {
				throw APIError.from(
					'FORBIDDEN',
					ORGANIZATION_ERROR.CREATION_LIMIT_REACHED
				);
			}
			await organizationDefaults.initializeById(organization.id, user.id);
			eventEmitter.emit(
				OrganizationEvents.CREATED,
				new OrganizationCreatedEvent(organization.id, user.id)
			);
		},
		beforeUpdateOrganization: async ({ organization }) => {
			const identity = validIdentity(organization);
			assertSlugNotReserved(identity.slug);
			return { data: identity };
		},
		beforeAddMember: async ({ organization }) => {
			assertNotPersonal(
				await loadOrganization(organizations, organization.id),
				ORGANIZATION_ERROR.PERSONAL_ORGANIZATION_UNSHARABLE
			);
		},
		beforeCreateInvitation: async ({ invitation, organization }) => {
			const stored = await loadOrganization(organizations, organization.id);
			assertNotPersonal(
				stored,
				ORGANIZATION_ERROR.PERSONAL_ORGANIZATION_UNSHARABLE
			);
			assertNotSuspended(stored);
			assertSingleBaseRole(invitation.role);
			await assertAssignable(organization.id, invitation.role);
		},
		beforeAcceptInvitation: async ({ organization }) => {
			assertNotSuspended(
				await loadOrganization(organizations, organization.id)
			);
		},
		beforeUpdateMemberRole: async ({ member, organization, newRole }) => {
			assertNotPersonal(
				await loadOrganization(organizations, organization.id),
				ORGANIZATION_ERROR.PERSONAL_ORGANIZATION_ROLE_FIXED
			);
			assertSingleBaseRole(newRole);
			await assertManageable(organization.id, member);
			await assertAssignable(organization.id, newRole);
		},
		beforeRemoveMember: async ({ member, organization }) => {
			await assertManageable(organization.id, member);
		},
		afterAcceptInvitation: ({ member }) =>
			emitMembershipChanged(member.organizationId, member.userId),
		afterRemoveMember: ({ member }) =>
			emitMembershipChanged(member.organizationId, member.userId),
		afterUpdateMemberRole: ({ member }) =>
			emitMembershipChanged(member.organizationId, member.userId),
	};
}
