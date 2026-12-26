/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { PrimaryKeyProp, type Rel } from '@mikro-orm/core';
import {
	Check,
	Entity,
	OneToOne,
	Property,
} from '@mikro-orm/decorators/legacy';
import { COMPOSE_DEFAULTS } from '@snapflow/schemas/compose/constants/compose.constants';
import { ComposeSourceType } from '@snapflow/schemas/compose/enums/compose-source-type.enum';
import { CancelPreviousDeployments } from '@snapflow/schemas/service/enums/cancel-previous-deployments.enum';
import { TriggerType } from '@snapflow/schemas/service/enums/trigger-type.enum';
import { GitSourcedService } from '../../git-source/entities/git-sourced-service.entity';
import {
	booleanColumn,
	nullableColumn,
	textColumn,
	uuidColumn,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Service } from '../../service/entities/service.entity';

@Entity({ tableName: 'compose' })
@Check({
	name: 'CHK_compose_source_type',
	expression: `"sourceType" in (${sqlValueList(ComposeSourceType)})`,
})
@Check({
	name: 'CHK_compose_trigger_type',
	expression: `"triggerType" in (${sqlValueList(TriggerType)})`,
})
@Check({
	name: 'CHK_compose_cancel_previous_deployments',
	expression: `"cancelPreviousDeployments" in (${sqlValueList(CancelPreviousDeployments)})`,
})
export class Compose extends GitSourcedService {
	[PrimaryKeyProp]?: 'service';

	@OneToOne({
		entity: () => Service,
		primary: true,
		owner: true,
		joinColumn: 'serviceId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_compose_service',
	})
	service: Rel<Service>;

	@Property({
		...varcharColumn('sourceType'),
		default: ComposeSourceType.GITHUB,
	})
	sourceType: ComposeSourceType = ComposeSourceType.GITHUB;

	@Property(nullableColumn(textColumn('encryptedComposeFile')))
	encryptedComposeFile: string | null = null;

	@Property({
		...textColumn('composePath'),
		default: COMPOSE_DEFAULTS.COMPOSE_PATH,
	})
	composePath: string = COMPOSE_DEFAULTS.COMPOSE_PATH;

	@Property({ ...booleanColumn('createEnvFile'), default: true })
	createEnvFile = true;

	@Property(nullableColumn(varcharColumn('templateId')))
	templateId: string | null = null;

	@Property(nullableColumn(uuidColumn('preparationDeploymentId')))
	preparationDeploymentId: string | null = null;

	@Property(nullableColumn(uuidColumn('preparationJobId')))
	preparationJobId: string | null = null;

	@Property(nullableColumn(textColumn('encryptedPrepared')))
	encryptedPrepared: string | null = null;

	@Property(nullableColumn(textColumn('encryptedLastDeployed')))
	encryptedLastDeployed: string | null = null;
}
