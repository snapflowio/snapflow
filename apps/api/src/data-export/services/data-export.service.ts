/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FilterQuery } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { AuditLog } from '../../audit/entities/audit-log.entity';
import { withoutStaffIdentity } from '../../audit/utils/audit-staff-identity.util';
import { Account } from '../../auth/entities/account.entity';
import { ApiKey } from '../../auth/entities/api-key.entity';
import { Passkey } from '../../auth/entities/passkey.entity';
import { Session } from '../../auth/entities/session.entity';
import { BillingProfile } from '../../billing/entities/billing-profile.entity';
import { BillingReceipt } from '../../billing/entities/billing-receipt.entity';
import { BillingTaxEvidence } from '../../billing/entities/billing-tax-evidence.entity';
import { Destination } from '../../destination/entities/destination.entity';
import { GitProvider } from '../../git-provider/entities/git-provider.entity';
import { Machine } from '../../machine/entities/machine.entity';
import { HostProfile } from '../../marketplace/entities/host-profile.entity';
import { NotificationChannel } from '../../notification-channel/entities/notification-channel.entity';
import { Invitation } from '../../organization/entities/invitation.entity';
import { Member } from '../../organization/entities/member.entity';
import { Organization } from '../../organization/entities/organization.entity';
import { Registry } from '../../registry/entities/registry.entity';
import { Secret } from '../../secrets/entities/secret.entity';
import { PaymentWallet } from '../../settlement/entities/wallets/payment-wallet.entity';
import { TeamWallet } from '../../settlement/entities/wallets/team-wallet.entity';
import { TeamWalletOwner } from '../../settlement/entities/wallets/team-wallet-owner.entity';
import { SshKey } from '../../ssh-key/entities/ssh-key.entity';
import { customerVisibleAudit } from '../../support-access/queries/customer-visible-audit.query';
import { Tag } from '../../tag/entities/tag.entity';
import { User } from '../../user/entities/user.entity';
import { WebhookEndpoint } from '../../webhook/entities/webhook-endpoint.entity';
import { CREATED_ORDER } from '../constants/data-export.constants';
import { exportAccountRecords } from '../utils/export-account-records.util';
import { exportOrganizationRecords } from '../utils/export-organization-records.util';
import { exportProjectResources } from '../utils/export-project-resources.util';
import {
	exportRow,
	exportRows,
	exportRowsInPages,
	pickFields,
} from '../utils/export-rows.util';

const AUDIT_LOG_FIELDS = [
	'id',
	'actorDisplayName',
	'actorEmail',
	'organizationId',
	'action',
	'targetType',
	'targetId',
	'statusCode',
	'ipAddress',
	'userAgent',
	'createdAt',
] as const;

const ISSUED_ORDER = { issuedAt: 'asc', id: 'asc' } as const;

function exportAuditLogs(manager: EntityManager, where: FilterQuery<AuditLog>) {
	return exportRowsInPages(
		manager,
		AuditLog,
		{ $and: [where, customerVisibleAudit()] },
		[...AUDIT_LOG_FIELDS, 'staffAction', 'impersonatedBy'],
		CREATED_ORDER,
		(row) => pickFields(withoutStaffIdentity(row), AUDIT_LOG_FIELDS)
	);
}

@Injectable()
export class DataExportService {
	constructor(private readonly entityManager: EntityManager) {}

	async account(userId: string) {
		const manager = this.entityManager.fork();
		const user = await exportRow(manager, User, { id: userId }, [
			'id',
			'name',
			'email',
			'emailVerified',
			'image',
			'role',
			'accessStatus',
			'accessDecidedAt',
			'banned',
			'banReason',
			'banExpires',
			'twoFactorEnabled',
			'onboardingGoal',
			'onboardingStep',
			'onboardingCompletedAt',
			'lastLoginAt',
			'createdAt',
			'updatedAt',
		]);
		return {
			user,
			logins: exportRows(manager, Account, { user: userId }, [
				'providerId',
				'accountId',
				'scope',
				'createdAt',
			]),
			sessions: exportRows(
				manager,
				Session,
				{ user: userId, impersonatedBy: null },
				['ipAddress', 'userAgent', 'createdAt', 'expiresAt']
			),
			passkeys: exportRows(manager, Passkey, { user: userId }, [
				'name',
				'deviceType',
				'backedUp',
				'createdAt',
			]),
			memberships: exportRows(manager, Member, { userId }, [
				'organizationId',
				'role',
				'createdAt',
			]),
			walletKeys: exportRows(manager, TeamWalletOwner, { userId }, [
				'teamWalletId',
				'signerAddress',
				'status',
				'createdAt',
			]),
			...(await exportAccountRecords(manager, userId, user?.email ?? '')),
			activity: exportAuditLogs(manager, {
				$or: [{ userId }, { actorId: userId }],
			}),
		};
	}

	async organization(organizationId: string) {
		const manager = this.entityManager.fork();
		const where = { organizationId };
		const organization = await exportRow(
			manager,
			Organization,
			{ id: organizationId },
			['id', 'name', 'slug', 'personal', 'createdAt']
		);
		const billingProfile = await exportRow(manager, BillingProfile, where, [
			'customerType',
			'legalName',
			'addressLine1',
			'addressLine2',
			'city',
			'region',
			'postalCode',
			'country',
			'vatIdValidatedAt',
			'vatIdValidationName',
			'declaredCountry',
			'ipCountryAtDeclaration',
			'ipRegionAtDeclaration',
			'declaredAt',
			'updatedAt',
		]);
		const hostProfile = await exportRow(manager, HostProfile, where, [
			'displayName',
			'description',
			'createdAt',
			'updatedAt',
		]);
		return {
			organization,
			members: exportRows(manager, Member, where, [
				'userId',
				'role',
				'createdAt',
			]),
			invitations: exportRows(manager, Invitation, where, [
				'email',
				'role',
				'status',
				'expiresAt',
				'createdAt',
			]),
			billingProfile,
			billingTaxHistory: exportRows(manager, BillingTaxEvidence, where, [
				'customerType',
				'country',
				'declaredCountry',
				'ipCountryAtDeclaration',
				'ipRegionAtDeclaration',
				'declaredAt',
				'vatIdValidatedAt',
				'vatIdConfirmedAt',
				'vatIdValidationName',
				'vatIdRejectedAt',
				'recordedAt',
			]),
			receipts: exportRowsInPages(
				manager,
				BillingReceipt,
				where,
				['id', 'month', 'sequence', 'issuedAt', 'billTo', 'content'],
				ISSUED_ORDER
			),
			teamWallet: await exportRow(manager, TeamWallet, where, [
				'chainId',
				'safeAddress',
				'recoveryOwnerKind',
				'recoveryOwnerAddress',
				'createdAt',
			]),
			paymentWallets: exportRows(manager, PaymentWallet, where, [
				'address',
				'verifiedAt',
				'createdAt',
			]),
			apiKeys: exportRows(manager, ApiKey, { referenceId: organizationId }, [
				'name',
				'start',
				'enabled',
				'permissions',
				'expiresAt',
				'lastRequest',
				'createdAt',
			]),
			machines: exportRowsInPages(
				manager,
				Machine,
				where,
				[
					'id',
					'name',
					'state',
					'country',
					'region',
					'city',
					'tier',
					'createdAt',
				],
				CREATED_ORDER
			),
			...exportProjectResources(manager, organizationId),
			backupDestinations: exportRows(manager, Destination, where, [
				'id',
				'name',
				'endpoint',
				'region',
				'bucket',
				'encryptionEnabled',
				'createdAt',
				'updatedAt',
			]),
			gitProviders: exportRows(manager, GitProvider, where, [
				'id',
				'type',
				'name',
				'url',
				'account',
				'namespaces',
				'sharedWithOrganization',
				'createdAt',
				'updatedAt',
			]),
			sshKeys: exportRows(manager, SshKey, where, [
				'id',
				'name',
				'description',
				'type',
				'publicKey',
				'fingerprint',
				'lastUsedAt',
				'createdAt',
				'updatedAt',
			]),
			notificationChannels: exportRows(manager, NotificationChannel, where, [
				'id',
				'name',
				'type',
				'enabled',
				'createdAt',
				'updatedAt',
			]),
			tags: exportRows(manager, Tag, where, ['name', 'color', 'createdAt']),
			secrets: exportRows(manager, Secret, where, [
				'name',
				'description',
				'createdAt',
				'updatedAt',
			]),
			webhooks: exportRows(manager, WebhookEndpoint, where, [
				'url',
				'description',
				'eventTypes',
				'enabled',
				'createdAt',
			]),
			registries: exportRows(manager, Registry, where, [
				'id',
				'registryName',
				'registryUrl',
				'username',
				'imagePrefix',
				'registryType',
				'createdAt',
				'updatedAt',
			]),
			hostProfile,
			...(await exportOrganizationRecords(manager, organizationId)),
			activity: exportAuditLogs(manager, where),
		};
	}
}
