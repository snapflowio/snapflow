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
import { Account } from '../../auth/entities/account.entity';
import { ApiKey } from '../../auth/entities/api-key.entity';
import { Passkey } from '../../auth/entities/passkey.entity';
import { Session } from '../../auth/entities/session.entity';
import { BillingProfile } from '../../billing/entities/billing-profile.entity';
import { BillingReceipt } from '../../billing/entities/billing-receipt.entity';
import { DockerRegistry } from '../../docker-registry/entities/docker-registry.entity';
import { Machine } from '../../machine/entities/machine.entity';
import { HostProfile } from '../../marketplace/entities/host-profile.entity';
import { CustomDomain } from '../../networking/entities/custom-domain.entity';
import { Invitation } from '../../organization/entities/invitation.entity';
import { Member } from '../../organization/entities/member.entity';
import { Organization } from '../../organization/entities/organization.entity';
import { Sandbox } from '../../sandbox/entities/sandbox.entity';
import { Secret } from '../../secrets/entities/secret.entity';
import { PaymentWallet } from '../../settlement/entities/payment-wallet.entity';
import { TeamWallet } from '../../settlement/entities/team-wallet.entity';
import { TeamWalletOwner } from '../../settlement/entities/team-wallet-owner.entity';
import { Snapshot } from '../../snapshot/entities/snapshot.entity';
import { User } from '../../user/entities/user.entity';
import { Volume } from '../../volume/entities/volume.entity';
import { WebhookEndpoint } from '../../webhook/entities/webhook-endpoint.entity';
import {
	exportRow,
	exportRows,
	exportRowsInPages,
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

const CREATED_ORDER = { createdAt: 'asc', id: 'asc' } as const;
const ISSUED_ORDER = { issuedAt: 'asc', id: 'asc' } as const;

function exportAuditLogs(manager: EntityManager, where: FilterQuery<AuditLog>) {
	return exportRowsInPages(
		manager,
		AuditLog,
		where,
		AUDIT_LOG_FIELDS,
		CREATED_ORDER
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
			'twoFactorEnabled',
			'acceptedTermsVersion',
			'termsAcceptedAt',
			'createdAt',
			'updatedAt',
		]);
		return {
			user,
			logins: exportRows(manager, Account, { user: userId }, [
				'providerId',
				'accountId',
				'createdAt',
			]),
			sessions: exportRows(manager, Session, { user: userId }, [
				'ipAddress',
				'userAgent',
				'createdAt',
				'expiresAt',
			]),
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
			activity: exportAuditLogs(manager, { userId }),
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
			'legalName',
			'addressLine1',
			'addressLine2',
			'city',
			'region',
			'postalCode',
			'country',
			'taxId',
			'updatedAt',
		]);
		const hostProfile = await exportRow(manager, HostProfile, where, [
			'displayName',
			'description',
			'hostTermsVersion',
			'hostTermsAcceptedAt',
			'hostTermsAcceptedBy',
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
				['id', 'name', 'state', 'country', 'city', 'tier', 'createdAt'],
				CREATED_ORDER
			),
			sandboxes: exportRowsInPages(
				manager,
				Sandbox,
				where,
				['id', 'name', 'state', 'snapshot', 'sourceImage', 'createdAt'],
				CREATED_ORDER
			),
			snapshots: exportRowsInPages(
				manager,
				Snapshot,
				where,
				['id', 'name', 'imageName', 'state', 'createdAt'],
				CREATED_ORDER
			),
			volumes: exportRowsInPages(
				manager,
				Volume,
				where,
				['id', 'name', 'sizeGiB', 'state', 'createdAt'],
				CREATED_ORDER
			),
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
			registries: exportRows(manager, DockerRegistry, where, [
				'id',
				'name',
				'url',
				'username',
				'project',
				'registryType',
				'createdAt',
				'updatedAt',
			]),
			customDomains: exportRows(manager, CustomDomain, where, [
				'id',
				'sandboxId',
				'exposureId',
				'hostname',
				'state',
				'activatedAt',
				'createdAt',
				'updatedAt',
			]),
			hostProfile,
			activity: exportAuditLogs(manager, where),
		};
	}
}
