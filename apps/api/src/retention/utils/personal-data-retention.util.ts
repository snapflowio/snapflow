/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CustomerType } from '@snapflow/schemas/billing/constants/customer-type.constants';
import { MachinePublicAddress } from '../../abuse/entities/machine-public-address.entity';
import { AUDIT_ACTOR_TYPE } from '../../audit/constants/audit-principal.constants';
import { AuditLog } from '../../audit/entities/audit-log.entity';
import { AUDIT_LOG_RETENTION_SETTING } from '../../audit/entities/audit-log.triggers';
import { Session } from '../../auth/entities/session.entity';
import { BillingProfile } from '../../billing/entities/billing-profile.entity';
import { BillingTaxEvidence } from '../../billing/entities/billing-tax-evidence.entity';
import { DeletedAccount } from '../../legal/entities/deleted-account.entity';
import { LegalAcceptance } from '../../legal/entities/legal-acceptance.entity';
import { HostProfile } from '../../marketplace/entities/host-profile.entity';
import { NotificationChannel } from '../../notification-channel/entities/notification-channel.entity';
import { Invitation } from '../../organization/entities/invitation.entity';
import { Organization } from '../../organization/entities/organization.entity';
import { OrganizationSuspension } from '../../organization/entities/organization-suspension.entity';
import { WebhookEndpoint } from '../../webhook/entities/webhook-endpoint.entity';
import { SCRUBBED_PERSONAL_DATA } from '../constants/data-retention.constants';
import type {
	RetentionPeriods,
	RetentionScrubTarget,
	RetentionTarget,
} from '../types/retention-target.types';
import { olderThanDays, truncatedIpAddress } from './retention-sql.util';

const IP_ADDRESS_COLUMN = '"ipAddress"';

const ipTruncationTarget = (
	label: string,
	entity: RetentionScrubTarget['entity'],
	retentionDays: number,
	transactionSetting?: RetentionScrubTarget['transactionSetting']
): RetentionScrubTarget => ({
	label,
	entity,
	transactionSetting,
	where: `${olderThanDays('target."createdAt"')}
		AND target.${IP_ADDRESS_COLUMN} IS DISTINCT FROM ${truncatedIpAddress(`target.${IP_ADDRESS_COLUMN}`)}`,
	bindings: [retentionDays],
	assignments: `${IP_ADDRESS_COLUMN} = ${truncatedIpAddress(IP_ADDRESS_COLUMN)}`,
});

export const deletedOrganization = (organizationColumn: string): string =>
	`EXISTS (SELECT 1 FROM organization
		WHERE organization.id = ${organizationColumn}
		  AND organization."deletedAt" IS NOT NULL)`;

const deletedOrganizationOlderThanDays = (organizationColumn: string): string =>
	`EXISTS (SELECT 1 FROM organization
		WHERE organization.id = ${organizationColumn}
		  AND ${olderThanDays('organization."deletedAt"')})`;

const deletedOrganizationWithoutCharges = `${deletedOrganizationOlderThanDays('target."organizationId"')}
	AND NOT EXISTS (SELECT 1 FROM billing_line_item line
		WHERE line."customerOrganizationId" = target."organizationId")
	AND NOT EXISTS (SELECT 1 FROM storage_charge charge
		WHERE charge."organizationId" = target."organizationId")`;

export function personalDataPruneTargets(
	periods: RetentionPeriods
): RetentionTarget[] {
	return [
		{
			label: 'audit logs',
			entity: AuditLog,
			where: olderThanDays('target."createdAt"'),
			bindings: [periods.auditLogDays],
			transactionSetting: AUDIT_LOG_RETENTION_SETTING,
		},
		{
			label: 'expired invitations',
			entity: Invitation,
			where: olderThanDays('target."expiresAt"'),
			bindings: [periods.expiredInvitationDays],
		},
		{
			label: 'machine public address history',
			entity: MachinePublicAddress,
			where: olderThanDays('target."lastSeenAt"'),
			bindings: [periods.machinePublicAddressDays],
		},
		{
			label: 'billing profiles of deleted organizations without charges',
			entity: BillingProfile,
			where: deletedOrganizationWithoutCharges,
			bindings: [periods.deletedOrganizationDays],
		},
		{
			label: 'billing tax evidence of deleted organizations without charges',
			entity: BillingTaxEvidence,
			where: deletedOrganizationWithoutCharges,
			bindings: [periods.deletedOrganizationDays],
			transactionSetting: AUDIT_LOG_RETENTION_SETTING,
		},
		{
			label: 'notification channels of deleted organizations',
			entity: NotificationChannel,
			where: deletedOrganization('target."organizationId"'),
			bindings: [],
		},
		{
			label: 'webhook endpoints of deleted organizations',
			entity: WebhookEndpoint,
			where: deletedOrganization('target."organizationId"'),
			bindings: [],
		},
		{
			label: 'acceptance records of long-deleted accounts',
			entity: LegalAcceptance,
			where: `NOT EXISTS (SELECT 1 FROM "user" account WHERE account.id = target."userId")
				AND EXISTS (SELECT 1 FROM deleted_account deleted
					WHERE deleted."userId" = target."userId"
					  AND ${olderThanDays('deleted."deletedAt"')})
				AND (target."organizationId" IS NULL
					OR ${deletedOrganizationOlderThanDays('target."organizationId"')})`,
			bindings: [periods.legalAcceptanceDays, periods.legalAcceptanceDays],
			transactionSetting: AUDIT_LOG_RETENTION_SETTING,
		},
		{
			label: 'deleted accounts without acceptance records',
			entity: DeletedAccount,
			where: `${olderThanDays('target."deletedAt"')}
				AND (target."forfeitedMicroUsd" IS NULL
					OR ${olderThanDays('target."deletedAt"')})
				AND NOT EXISTS (SELECT 1 FROM legal_acceptance acceptance
					WHERE acceptance."userId" = target."userId")`,
			bindings: [periods.legalAcceptanceDays, periods.financialRecordDays],
		},
	];
}

export function personalDataScrubTargets(
	periods: RetentionPeriods
): RetentionScrubTarget[] {
	return [
		ipTruncationTarget(
			'audit log IP addresses',
			AuditLog,
			periods.ipTruncationDays,
			AUDIT_LOG_RETENTION_SETTING
		),
		ipTruncationTarget(
			'sign-in session IP addresses',
			Session,
			periods.ipTruncationDays
		),
		{
			label: 'audit log identities of deleted accounts',
			entity: AuditLog,
			where: `target."actorType" = ?
				AND (target."actorEmail" IS NOT NULL OR target."actorDisplayName" IS NOT NULL
					OR target."ipAddress" IS NOT NULL OR target."userAgent" IS NOT NULL)
				AND NOT EXISTS (SELECT 1 FROM "user" account WHERE account.id::text = target."actorId")`,
			bindings: [AUDIT_ACTOR_TYPE.HUMAN],
			assignments: `"actorEmail" = NULL, "actorDisplayName" = NULL, "ipAddress" = NULL, "userAgent" = NULL`,
			transactionSetting: AUDIT_LOG_RETENTION_SETTING,
		},
		{
			label: 'deleted organization details',
			entity: Organization,
			where: `${olderThanDays('target."deletedAt"')}
				AND (target.name <> '${SCRUBBED_PERSONAL_DATA.ORGANIZATION_NAME}' OR target.logo IS NOT NULL
					OR target.metadata IS NOT NULL OR target."suspensionReason" IS NOT NULL)`,
			bindings: [periods.deletedOrganizationDays],
			assignments: `name = '${SCRUBBED_PERSONAL_DATA.ORGANIZATION_NAME}', logo = NULL, metadata = NULL, "suspensionReason" = NULL`,
		},
		{
			label: 'billing addresses of deleted organizations',
			entity: BillingProfile,
			where: `${deletedOrganizationOlderThanDays('target."organizationId"')}
				AND (target."addressLine1" IS NOT NULL OR target."addressLine2" IS NOT NULL
					OR target.city IS NOT NULL OR target."postalCode" IS NOT NULL
					OR (target."customerType" = ? AND target."legalName" IS NOT NULL))`,
			bindings: [periods.deletedOrganizationDays, CustomerType.CONSUMER],
			assignments: `"addressLine1" = NULL, "addressLine2" = NULL, city = NULL, "postalCode" = NULL,
				"legalName" = CASE WHEN "customerType" = '${CustomerType.CONSUMER}' THEN NULL ELSE "legalName" END`,
		},
		{
			label: 'suspension reasons of deleted organizations',
			entity: OrganizationSuspension,
			where: `${deletedOrganizationOlderThanDays('target."organizationId"')}
				AND target.reason IS NOT NULL`,
			bindings: [periods.deletedOrganizationDays],
			assignments: 'reason = NULL',
		},
		{
			label: 'host profiles of deleted organizations',
			entity: HostProfile,
			where: `${deletedOrganizationOlderThanDays('target."organizationId"')}
				AND (target."displayName" <> '${SCRUBBED_PERSONAL_DATA.HOST_DISPLAY_NAME}' OR target.description IS NOT NULL)`,
			bindings: [periods.deletedOrganizationDays],
			assignments: `"displayName" = '${SCRUBBED_PERSONAL_DATA.HOST_DISPLAY_NAME}', description = NULL`,
		},
	];
}
