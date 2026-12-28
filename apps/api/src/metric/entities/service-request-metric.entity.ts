/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { PrimaryKeyProp } from '@mikro-orm/core';
import {
	Check,
	Entity,
	Index,
	ManyToOne,
	PrimaryKey,
	Property,
} from '@mikro-orm/decorators/legacy';
import {
	integerColumn,
	timestampColumn,
	uuidColumn,
} from '../../infra/database/utils/entity-columns.util';
import { Service } from '../../service/entities/service.entity';
import { LATENCY_BUCKET_COUNT } from '../constants/metric.constants';

@Entity({ tableName: 'service_request_metric' })
@Index({
	name: 'IDX_service_request_metric_started_at',
	properties: ['startedAt'],
})
@Check({
	name: 'CHK_service_request_metric_counts',
	expression: `"successes" >= 0 and "redirects" >= 0 and "clientErrors" >= 0 and "serverErrors" >= 0 and cardinality("latencyCounts") = ${LATENCY_BUCKET_COUNT}`,
})
export class ServiceRequestMetric {
	[PrimaryKeyProp]?: ['serviceId', 'startedAt', 'reporterId'];

	@ManyToOne({
		entity: () => Service,
		primary: true,
		mapToPk: true,
		joinColumn: 'serviceId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_service_request_metric_service',
	})
	serviceId: string;

	@PrimaryKey(timestampColumn('startedAt'))
	startedAt: Date;

	@PrimaryKey(uuidColumn('reporterId'))
	reporterId: string;

	@Property(integerColumn('successes'))
	successes: number;

	@Property(integerColumn('redirects'))
	redirects: number;

	@Property(integerColumn('clientErrors'))
	clientErrors: number;

	@Property(integerColumn('serverErrors'))
	serverErrors: number;

	@Property({
		type: 'integer[]',
		columnType: 'integer[]',
		fieldName: 'latencyCounts',
	})
	latencyCounts: number[];
}
