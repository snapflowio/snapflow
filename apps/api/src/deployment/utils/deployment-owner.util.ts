/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	DEPLOYMENT_OWNER_COLUMN,
	type DeploymentOwnerColumn,
} from '../constants/deployment.constants';
import type { Deployment } from '../entities/deployment.entity';
import type { DeploymentOwner } from '../types/deployment-owner.types';

export function deploymentOwnerColumns(
	owner: DeploymentOwner
): Partial<Pick<Deployment, DeploymentOwnerColumn>> {
	return { [DEPLOYMENT_OWNER_COLUMN[owner.kind]]: owner.id };
}
