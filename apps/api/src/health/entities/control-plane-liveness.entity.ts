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
	PrimaryKey,
	Property,
} from '@mikro-orm/decorators/legacy';
import { timestampColumn } from '../../infra/database/utils/entity-columns.util';

@Entity({ tableName: 'control_plane_liveness' })
@Check({
	name: 'CHK_control_plane_liveness_order',
	expression: '"lastSeenAt" >= "startedAt"',
})
export class ControlPlaneLiveness {
	[OptionalProps]?: 'id';

	@PrimaryKey({
		type: 'uuid',
		columnType: 'uuid',
		defaultRaw: 'gen_random_uuid()',
	})
	id: string;

	@Property(timestampColumn('startedAt'))
	startedAt: Date;

	@Property(timestampColumn('lastSeenAt'))
	lastSeenAt: Date;
}
