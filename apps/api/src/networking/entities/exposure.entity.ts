/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Check,
	Entity,
	Index,
	ManyToOne,
	PrimaryKey,
	Property,
} from '@mikro-orm/decorators/legacy';
import {
	jsonColumn,
	uuidColumn,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { Organization } from '../../organization/entities/organization.entity';
import { Workload } from '../../workload/entities/workload.entity';
import type { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import {
	EXPOSURE_PLATFORM_HOSTNAME_CONSTRAINT,
	EXPOSURE_TARGET_HOST,
	type ExposureTargetHost,
} from '../constants/exposure.constants';
import { NETWORKING_LIMITS } from '../constants/networking.constants';
import { NETWORKING_DATABASE_CHECK } from '../constants/networking-database-check.constants';
import {
	EXPOSURE_DESIRED_STATE,
	type ExposureDesiredState,
} from '../enums/exposure-desired-state.enum';
import { type ExposureKind } from '../enums/exposure-kind.enum';
import {
	EXPOSURE_OBSERVED_STATE,
	type ExposureObservedState,
} from '../enums/exposure-observed-state.enum';
import { type ExposureVisibility } from '../enums/exposure-visibility.enum';
import { type NetworkProtocol } from '../enums/network-protocol.enum';
import { type SystemExposureService } from '../enums/system-exposure-service.enum';
import type {
	ExposureDomainRoute,
	ExposurePolicy,
} from '../types/networking.types';
import { PublicPortReservation } from './public-port-reservation.entity';

@Entity({ tableName: 'exposure' })
@Check({
	name: 'CHK_exposure_generation',
	expression: '"generation" > 0',
})
@Check({
	name: 'CHK_exposure_kind',
	expression: NETWORKING_DATABASE_CHECK.exposureKind,
})
@Check({
	name: 'CHK_exposure_protocol',
	expression: NETWORKING_DATABASE_CHECK.exposureProtocol,
})
@Check({
	name: 'CHK_exposure_kind_protocol',
	expression: NETWORKING_DATABASE_CHECK.exposureKindProtocol,
})
@Check({
	name: 'CHK_exposure_visibility',
	expression: NETWORKING_DATABASE_CHECK.exposureVisibility,
})
@Check({
	name: 'CHK_exposure_target_port',
	expression: `"targetPort" >= ${NETWORKING_LIMITS.minimumPort} and "targetPort" <= ${NETWORKING_LIMITS.maximumPort}`,
})
@Check({
	name: 'CHK_exposure_system_service',
	expression: NETWORKING_DATABASE_CHECK.exposureSystemService,
})
@Check({
	name: 'CHK_exposure_system_lease',
	expression: NETWORKING_DATABASE_CHECK.exposureSystemLease,
})
@Check({
	name: 'CHK_exposure_target',
	expression: NETWORKING_DATABASE_CHECK.exposureTarget,
})
@Check({
	name: 'CHK_exposure_owner',
	expression: NETWORKING_DATABASE_CHECK.exposureOwner,
})
@Check({
	name: 'CHK_exposure_service_route',
	expression: NETWORKING_DATABASE_CHECK.exposureServiceRoute,
})
@Check({
	name: 'CHK_exposure_desired_state',
	expression: NETWORKING_DATABASE_CHECK.exposureDesiredState,
})
@Check({
	name: 'CHK_exposure_observed_state',
	expression: NETWORKING_DATABASE_CHECK.exposureObservedState,
})
@Index({
	name: 'UQ_exposure_name',
	expression: `create unique index "UQ_exposure_name" on "exposure" ("workloadId", "name") where "desiredState" <> '${EXPOSURE_DESIRED_STATE.DELETED}'`,
})
@Index({
	name: 'UQ_exposure_backend_fence',
	expression:
		'create unique index "UQ_exposure_backend_fence" on "exposure" ("id", "workloadId", "generation", "protocol", "targetPort")',
})
@Index({
	name: EXPOSURE_PLATFORM_HOSTNAME_CONSTRAINT,
	expression: `create unique index "${EXPOSURE_PLATFORM_HOSTNAME_CONSTRAINT}" on "exposure" ("platformHostname") where "platformHostname" is not null and "desiredState" <> '${EXPOSURE_DESIRED_STATE.DELETED}'`,
})
@Index({
	name: 'IDX_exposure_dns_hostname',
	expression: `create index "IDX_exposure_dns_hostname" on "exposure" ("dnsHostname") where "dnsHostname" is not null and "desiredState" <> '${EXPOSURE_DESIRED_STATE.DELETED}'`,
})
@Index({
	name: 'IDX_exposure_organization_state',
	properties: ['organizationId', 'observedState'],
})
@Index({
	name: 'UQ_exposure_workload_domain',
	expression: `create unique index "UQ_exposure_workload_domain" on "exposure" ("workloadId", "domainId") where "domainId" is not null and "desiredState" <> '${EXPOSURE_DESIRED_STATE.DELETED}'`,
})
@Index({
	name: 'UQ_exposure_workload_port_reservation',
	expression: `create unique index "UQ_exposure_workload_port_reservation" on "exposure" ("workloadId", "publicPortReservationId") where "publicPortReservationId" is not null and "desiredState" <> '${EXPOSURE_DESIRED_STATE.DELETED}'`,
})
@Index({
	name: 'IDX_exposure_public_port_reservation',
	expression:
		'create index "IDX_exposure_public_port_reservation" on "exposure" ("publicPortReservationId") where "publicPortReservationId" is not null',
})
@Index({
	name: 'IDX_exposure_domain',
	expression:
		'create index "IDX_exposure_domain" on "exposure" ("domainId") where "domainId" is not null',
})
@Index({
	name: 'IDX_exposure_workload',
	properties: ['workloadId'],
})
@Index({
	name: 'IDX_exposure_sandbox',
	properties: ['sandboxId'],
})
@Index({
	name: 'IDX_exposure_service',
	properties: ['serviceId'],
})
@Index({
	name: 'IDX_exposure_preview_deployment',
	properties: ['previewDeploymentId'],
})
@Index({
	name: 'UQ_exposure_system_service',
	expression: `create unique index "UQ_exposure_system_service" on "exposure" ("workloadId", "systemService") where "systemService" is not null and "desiredState" <> '${EXPOSURE_DESIRED_STATE.DELETED}'`,
})
export class Exposure {
	@PrimaryKey({
		type: 'uuid',
		columnType: 'uuid',
		defaultRaw: 'gen_random_uuid()',
	})
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_exposure_organization',
	})
	organizationId: string;

	@ManyToOne({
		entity: () => Workload,
		mapToPk: true,
		joinColumn: 'workloadId',
		columnType: 'varchar',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_exposure_workload',
	})
	workloadId: string;

	@Property({ ...varcharColumn('ownerKind') })
	ownerKind: WorkloadOwnerKind;

	@Property({ ...varcharColumn('sandboxId'), nullable: true })
	sandboxId: string | null = null;

	@Property({ ...uuidColumn('serviceId'), nullable: true })
	serviceId: string | null = null;

	@Property({ ...uuidColumn('previewDeploymentId'), nullable: true })
	previewDeploymentId: string | null = null;

	@Property({ ...uuidColumn('domainId'), nullable: true })
	domainId: string | null = null;

	@Property({ ...jsonColumn('domainRoute'), nullable: true })
	domainRoute: ExposureDomainRoute | null = null;

	@ManyToOne({
		entity: () => PublicPortReservation,
		mapToPk: true,
		joinColumn: 'publicPortReservationId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_exposure_public_port_reservation',
	})
	publicPortReservationId: string | null = null;

	@Property({
		type: 'string',
		columnType: `varchar(${NETWORKING_LIMITS.maximumNameLength})`,
	})
	name: string;

	@Property({
		type: 'string',
		columnType: 'varchar',
	})
	kind: ExposureKind;

	@Property({
		type: 'string',
		columnType: 'varchar',
	})
	protocol: NetworkProtocol;

	@Property({
		type: 'string',
		columnType: 'varchar',
		nullable: true,
	})
	visibility: ExposureVisibility | null;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'systemService',
		nullable: true,
	})
	systemService: SystemExposureService | null;

	@Property({
		type: 'string',
		columnType: `varchar(${NETWORKING_LIMITS.maximumHostnameLength})`,
		fieldName: 'targetHost',
		default: EXPOSURE_TARGET_HOST.RUNTIME,
	})
	targetHost: ExposureTargetHost = EXPOSURE_TARGET_HOST.RUNTIME;

	@Property({
		type: 'string',
		columnType: `varchar(${NETWORKING_LIMITS.maximumTargetReferenceLength})`,
		fieldName: 'targetReference',
		nullable: true,
	})
	targetReference: string | null;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'targetPort',
	})
	targetPort: number;

	@Property({
		type: 'json',
		columnType: 'jsonb',
	})
	policy: ExposurePolicy;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'desiredState',
		default: EXPOSURE_DESIRED_STATE.ACTIVE,
	})
	desiredState: ExposureDesiredState = EXPOSURE_DESIRED_STATE.ACTIVE;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'observedState',
		default: EXPOSURE_OBSERVED_STATE.PENDING,
	})
	observedState: ExposureObservedState = EXPOSURE_OBSERVED_STATE.PENDING;

	@Property({
		type: 'integer',
		columnType: 'integer',
		default: 1,
	})
	generation = 1;

	@Property({
		type: 'string',
		columnType: `varchar(${NETWORKING_LIMITS.maximumHostnameLength})`,
		fieldName: 'platformHostname',
		nullable: true,
	})
	platformHostname: string | null;

	@Property({
		type: 'string',
		columnType: `varchar(${NETWORKING_LIMITS.maximumHostnameLength})`,
		fieldName: 'dnsHostname',
		nullable: true,
	})
	dnsHostname: string | null;

	@Property({
		type: 'string',
		columnType: `varchar(${NETWORKING_LIMITS.maximumErrorLength})`,
		fieldName: 'lastError',
		nullable: true,
	})
	lastError: string | null;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'deletionRequestedAt',
		nullable: true,
	})
	deletionRequestedAt: Date | null;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'systemRequestedUntil',
		nullable: true,
	})
	systemRequestedUntil: Date | null;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'createdAt',
		defaultRaw: 'now()',
		onCreate: () => new Date(),
	})
	createdAt: Date;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'updatedAt',
		defaultRaw: 'now()',
		onCreate: () => new Date(),
		onUpdate: () => new Date(),
	})
	updatedAt: Date;
}
