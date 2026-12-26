/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import {
	type CredentialPermissions,
	parseOrganizationRoles,
} from '@snapflow/organization-access';
import { ApiKey } from '../../../auth/entities/api-key.entity';
import { OrganizationAccessService } from '../../../auth/services/organization-access.service';
import { storedApiKeyPermissions } from '../../../auth/utils/api-key-metadata.util';
import { AUTH_CREDENTIAL_TYPES } from '../../../common/types/organization-auth-context.types';
import { Member } from '../../../organization/entities/member.entity';
import { Organization } from '../../../organization/entities/organization.entity';
import {
	sandboxLocations,
	serviceLocations,
} from '../../../organization/queries/project-location.query';
import { MemberAccessService } from '../../../organization/services/member-access.service';
import {
	grantsPermission,
	type PermissionPair,
	toCredentialPermissions,
} from '../../../organization/utils/organization-permissions.util';
import { isSuspensionActive } from '../../../organization/utils/organization-suspension.util';
import { reachesLocation } from '../../../organization/utils/project-scope.util';
import { holdsOwnerRole } from '../../../settlement/queries/sanctions/member-organizations.query';
import { suspendedPersonIds } from '../../../settlement/queries/sanctions/person-access.query';
import { User } from '../../../user/entities/user.entity';
import { isBanActive } from '../../../user/utils/user-ban.util';
import {
	accessCredentialKey,
	findLiveAccessCredentials,
} from '../../queries/live-access-credential.query';
import type { AccessRequester } from '../../utils/protected-access-session.util';

export interface PrincipalAccess {
	key: string;
	principal: AccessRequester;
	permission: PermissionPair | null;
	serviceId: string | null;
	sandboxId: string | null;
}

type PrincipalMember = Pick<
	Member,
	'id' | 'organizationId' | 'userId' | 'role'
>;

interface EligibleAccess {
	access: PrincipalAccess;
	member: PrincipalMember;
}

interface CredentialGrant {
	permissions: CredentialPermissions | null;
	projectIds: readonly string[] | null;
}

const UNLIMITED_CREDENTIAL: CredentialGrant = {
	permissions: null,
	projectIds: null,
};

@Injectable()
export class AccessPrincipalStandingService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly organizationAccess: OrganizationAccessService,
		private readonly memberAccess: MemberAccessService
	) {}

	async findInGoodStanding(
		accesses: readonly PrincipalAccess[],
		observedAt: Date
	): Promise<Set<string>> {
		if (accesses.length === 0) return new Set();
		const manager = this.entityManager.fork();
		const eligible = await this.eligible(manager, accesses, observedAt);
		const [keyGrants, reachable, grantedKeys] = await Promise.all([
			this.apiKeyGrants(manager, eligible),
			this.reachability(manager, eligible),
			this.memberGrants(eligible),
		]);
		return new Set(
			eligible
				.filter(({ access, member }) => {
					const { credential } = access.principal;
					const grant =
						credential.type === AUTH_CREDENTIAL_TYPES.API_KEY
							? keyGrants.get(credential.id)
							: UNLIMITED_CREDENTIAL;
					return (
						grant !== undefined &&
						credentialPermits(grant, access.permission) &&
						(access.permission === null ||
							grantedKeys.has(grantKey(member, access.permission))) &&
						reachable({ access, member }, grant.projectIds)
					);
				})
				.map(({ access }) => access.key)
		);
	}

	private async eligible(
		manager: EntityManager,
		accesses: readonly PrincipalAccess[],
		observedAt: Date
	): Promise<EligibleAccess[]> {
		const principals = accesses.map(({ principal }) => principal);
		const userIds = [...new Set(principals.map(({ userId }) => userId))];
		const organizationIds = [
			...new Set(principals.map(({ organizationId }) => organizationId)),
		];
		const [users, organizations, members, liveCredentialKeys, suspended] =
			await Promise.all([
				manager.find(
					User,
					{ id: { $in: userIds } },
					{ fields: ['id', 'banned', 'banExpires'] }
				),
				manager.find(
					Organization,
					{ id: { $in: organizationIds }, deletedAt: null },
					{ fields: ['id', 'suspended', 'suspendedUntil'] }
				),
				manager.find(
					Member,
					{
						organizationId: { $in: organizationIds },
						userId: { $in: userIds },
					},
					{ fields: ['id', 'organizationId', 'userId', 'role'] }
				),
				findLiveAccessCredentials(
					manager,
					principals.map(({ credential }) => credential),
					observedAt
				),
				suspendedPersonIds(manager, userIds),
			]);
		const activeUserIds = new Set(
			users.filter((user) => !isBanActive(user, observedAt)).map(({ id }) => id)
		);
		const activeOrganizationIds = new Set(
			organizations
				.filter((organization) => !isSuspensionActive(organization, observedAt))
				.map(({ id }) => id)
		);
		const membersByKey = new Map(
			members.map((member) => [membershipKey(member), member])
		);
		return accesses.flatMap((access) => {
			const { principal } = access;
			const member = membersByKey.get(membershipKey(principal));
			const eligible =
				member !== undefined &&
				activeUserIds.has(principal.userId) &&
				activeOrganizationIds.has(principal.organizationId) &&
				liveCredentialKeys.has(accessCredentialKey(principal.credential)) &&
				(!suspended.has(principal.userId) ||
					holdsOwnerRole(parseOrganizationRoles(member.role)));
			return eligible ? [{ access, member }] : [];
		});
	}

	private async apiKeyGrants(
		manager: EntityManager,
		eligible: readonly EligibleAccess[]
	): Promise<Map<string, CredentialGrant>> {
		const apiKeyIds = new Set(
			eligible
				.map(({ access }) => access.principal.credential)
				.filter(({ type }) => type === AUTH_CREDENTIAL_TYPES.API_KEY)
				.map(({ id }) => id)
		);
		if (apiKeyIds.size === 0) return new Map();
		const apiKeys = await manager.find(
			ApiKey,
			{ id: { $in: [...apiKeyIds] } },
			{ fields: ['id', 'permissions', 'projectIds'] }
		);
		return new Map(
			apiKeys.map((key) => [
				key.id,
				{
					permissions: toCredentialPermissions(
						storedApiKeyPermissions(key.permissions)
					),
					projectIds: key.projectIds,
				},
			])
		);
	}

	private async memberGrants(
		eligible: readonly EligibleAccess[]
	): Promise<Set<string>> {
		const requested = new Map(
			eligible.flatMap(({ access: { permission }, member }) =>
				permission === null
					? []
					: [[grantKey(member, permission), { member, permission }] as const]
			)
		);
		const granted = await Promise.all(
			[...requested].map(async ([key, { member, permission }]) => {
				const pairs = await this.organizationAccess.grantedToMember(
					member.organizationId,
					parseOrganizationRoles(member.role),
					null,
					[permission]
				);
				return pairs.length > 0 ? key : null;
			})
		);
		return new Set(granted.filter((key) => key !== null));
	}

	private async reachability(
		manager: EntityManager,
		eligible: readonly EligibleAccess[]
	): Promise<
		(entry: EligibleAccess, keyProjectIds: readonly string[] | null) => boolean
	> {
		const accesses = eligible.map(({ access }) => access);
		const members = new Map(eligible.map(({ member }) => [member.id, member]));
		const [sandboxes, services, scopes] = await Promise.all([
			sandboxLocations(
				manager,
				accesses.flatMap(({ sandboxId }) => sandboxId ?? [])
			),
			serviceLocations(
				manager,
				accesses.flatMap(({ serviceId }) => serviceId ?? [])
			),
			this.memberAccess.memberScopes(
				[...members.values()].map(({ id, role }) => ({
					memberId: id,
					memberRoles: parseOrganizationRoles(role),
				}))
			),
		]);
		return ({ access, member }, keyProjectIds) => {
			const { principal, serviceId, sandboxId } = access;
			if (serviceId === null && sandboxId === null) return true;
			const location = sandboxId
				? sandboxes.get(sandboxId)
				: serviceId && services.get(serviceId);
			const scope = scopes.get(member.id);
			if (!location || !scope) return false;
			return (
				location.organizationId === principal.organizationId &&
				reachesLocation(scope, keyProjectIds, location)
			);
		};
	}
}

function credentialPermits(
	{ permissions }: CredentialGrant,
	permission: PermissionPair | null
): boolean {
	return (
		permissions === null ||
		permission === null ||
		grantsPermission(permissions, permission)
	);
}

function grantKey(
	{ organizationId, role }: PrincipalMember,
	{ resource, action }: PermissionPair
): string {
	return JSON.stringify([organizationId, role, resource, action]);
}

function membershipKey({
	organizationId,
	userId,
}: Pick<Member, 'organizationId' | 'userId'>): string {
	return `${organizationId}:${userId}`;
}
