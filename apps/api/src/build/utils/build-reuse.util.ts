/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import { DeploymentTrigger } from '@snapflow/schemas/deployment/enums/deployment-trigger.enum';
import type { Deployment } from '../../deployment/entities/deployment.entity';
import type { ServiceBuildRequest } from '../types/service-build.types';

const PREVIEW_REBUILD_TRIGGERS: ReadonlySet<DeploymentTrigger | null> = new Set(
	[DeploymentTrigger.MANUAL, DeploymentTrigger.API]
);

export function mustBuild(
	{ kind, trigger }: Pick<Deployment, 'kind' | 'trigger'>,
	{ definition }: Pick<ServiceBuildRequest, 'definition'>
): boolean {
	return (
		definition.cleanCache ||
		kind === DeploymentKind.REDEPLOY ||
		(kind === DeploymentKind.PREVIEW && PREVIEW_REBUILD_TRIGGERS.has(trigger))
	);
}
