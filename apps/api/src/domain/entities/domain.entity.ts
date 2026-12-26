/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { OptionalProps } from '@mikro-orm/core';
import {
	Check,
	Entity,
	Index,
	ManyToOne,
	PrimaryKey,
	Property,
} from '@mikro-orm/decorators/legacy';
import { DOMAIN_LIMITS } from '@snapflow/schemas/domain/constants/domain.constants';
import { DomainCertificateType } from '@snapflow/schemas/domain/enums/domain-certificate-type.enum';
import { DomainOwnerKind } from '@snapflow/schemas/domain/enums/domain-owner-kind.enum';
import { DomainVerificationState } from '@snapflow/schemas/domain/enums/domain-verification-state.enum';
import {
	booleanColumn,
	createdAtColumn,
	integerColumn,
	jsonColumn,
	nullableColumn,
	textColumn,
	timestampColumn,
	updatedAtColumn,
	uuidColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { NETWORKING_LIMITS } from '../../networking/constants/networking.constants';
import type { DomainVerificationRecord } from '../../networking/types/networking.types';
import { Organization } from '../../organization/entities/organization.entity';
import { PreviewDeployment } from '../../preview-deployment/entities/preview-deployment.entity';
import { Sandbox } from '../../sandbox/entities/sandbox.entity';
import { Service } from '../../service/entities/service.entity';

const hostnameColumn = (fieldName: string) => ({
	type: 'string',
	columnType: `varchar(${NETWORKING_LIMITS.maximumHostnameLength})`,
	fieldName,
});

@Entity({ tableName: 'domain' })
@Check({
	name: 'CHK_domain_owner',
	expression: `("ownerKind" = '${DomainOwnerKind.SERVICE}' and "serviceId" is not null and "previewDeploymentId" is null and "sandboxId" is null) or ("ownerKind" = '${DomainOwnerKind.PREVIEW}' and "previewDeploymentId" is not null and "serviceId" is null and "sandboxId" is null) or ("ownerKind" = '${DomainOwnerKind.SANDBOX}' and "sandboxId" is not null and "serviceId" is null and "previewDeploymentId" is null)`,
})
@Check({
	name: 'CHK_domain_certificate_type',
	expression: `"certificateType" in (${sqlValueList(DomainCertificateType)})`,
})
@Check({
	name: 'CHK_domain_verification_state',
	expression: `"verificationState" in (${sqlValueList(DomainVerificationState)})`,
})
@Check({
	name: 'CHK_domain_port',
	expression: `"port" >= ${DOMAIN_LIMITS.MINIMUM_PORT} and "port" <= ${DOMAIN_LIMITS.MAXIMUM_PORT}`,
})
@Index({
	name: 'UQ_domain_route',
	expression: `create unique index "UQ_domain_route" on "domain" ("host", "path") where "enabled" and ("certificateType" = '${DomainCertificateType.PLATFORM}' or "ownershipVerifiedAt" is not null)`,
})
@Index({
	name: 'IDX_domain_service_created',
	properties: ['serviceId', 'createdAt'],
})
@Index({
	name: 'IDX_domain_preview_deployment',
	properties: ['previewDeploymentId'],
})
@Index({
	name: 'IDX_domain_organization_certificate',
	properties: ['organizationId', 'certificateType'],
})
@Index({
	name: 'IDX_domain_verification_due',
	properties: ['certificateType', 'lastSynchronizedAt'],
})
@Index({
	name: 'IDX_domain_sandbox_created',
	properties: ['sandboxId', 'createdAt'],
})
@Index({
	name: 'IDX_domain_host',
	properties: ['host'],
})
@Index({
	name: 'IDX_domain_origin_hostname',
	properties: ['originHostname'],
})
export class Domain {
	[OptionalProps]?:
		| 'createdAt'
		| 'updatedAt'
		| 'serviceId'
		| 'previewDeploymentId'
		| 'sandboxId'
		| 'serviceName'
		| 'ownershipToken'
		| 'ownershipVerifiedAt'
		| 'originHostname'
		| 'providerId'
		| 'providerHostnameStatus'
		| 'certificateStatus'
		| 'verificationRecords'
		| 'activatedAt'
		| 'lastSynchronizedAt'
		| 'lastError';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_domain_organization',
	})
	organizationId: string;

	@Property(varcharColumn('ownerKind'))
	ownerKind: DomainOwnerKind;

	@ManyToOne({
		entity: () => Service,
		mapToPk: true,
		joinColumn: 'serviceId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_domain_service',
	})
	serviceId: string | null = null;

	@ManyToOne({
		entity: () => PreviewDeployment,
		mapToPk: true,
		joinColumn: 'previewDeploymentId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_domain_preview_deployment',
	})
	previewDeploymentId: string | null = null;

	@ManyToOne({
		entity: () => Sandbox,
		mapToPk: true,
		joinColumn: 'sandboxId',
		columnType: 'varchar',
		nullable: true,
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_domain_sandbox',
	})
	sandboxId: string | null = null;

	@Property(hostnameColumn('host'))
	host: string;

	@Property(textColumn('path'))
	path: string;

	@Property(textColumn('internalPath'))
	internalPath: string;

	@Property(booleanColumn('stripPath'))
	stripPath: boolean;

	@Property(integerColumn('port'))
	port: number;

	@Property(booleanColumn('https'))
	https: boolean;

	@Property(booleanColumn('noIndex'))
	noIndex: boolean;

	@Property(booleanColumn('enabled'))
	enabled: boolean;

	@Property(varcharColumn('certificateType'))
	certificateType: DomainCertificateType;

	@Property(nullableColumn(textColumn('serviceName')))
	serviceName: string | null = null;

	@Property(varcharColumn('verificationState'))
	verificationState: DomainVerificationState;

	@Property(timestampColumn('verificationStartedAt'))
	verificationStartedAt: Date;

	@Property(nullableColumn(uuidColumn('ownershipToken')))
	ownershipToken: string | null = null;

	@Property(nullableColumn(timestampColumn('ownershipVerifiedAt')))
	ownershipVerifiedAt: Date | null = null;

	@Property(nullableColumn(hostnameColumn('originHostname')))
	originHostname: string | null = null;

	@Property(nullableColumn(varcharColumn('providerId')))
	providerId: string | null = null;

	@Property(nullableColumn(varcharColumn('providerHostnameStatus')))
	providerHostnameStatus: string | null = null;

	@Property(nullableColumn(varcharColumn('certificateStatus')))
	certificateStatus: string | null = null;

	@Property({
		...jsonColumn('verificationRecords'),
		defaultRaw: "'[]'::jsonb",
	})
	verificationRecords: DomainVerificationRecord[] = [];

	@Property(nullableColumn(timestampColumn('activatedAt')))
	activatedAt: Date | null = null;

	@Property(nullableColumn(timestampColumn('lastSynchronizedAt')))
	lastSynchronizedAt: Date | null = null;

	@Property({
		type: 'string',
		columnType: `varchar(${NETWORKING_LIMITS.maximumErrorLength})`,
		fieldName: 'lastError',
		nullable: true,
	})
	lastError: string | null = null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}
