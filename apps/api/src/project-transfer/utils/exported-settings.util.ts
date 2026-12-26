/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { wrap } from '@mikro-orm/core';
import { DeployTarget } from '@snapflow/schemas/environment/enums/deploy-target.enum';
import type { Service } from '../../service/entities/service.entity';
import { PROJECT_TRANSFER_WARNING } from '../constants/project-transfer.constants';

export function portableSettings(service: Service, warnings: string[]) {
	const settings = wrap(service).toObject();
	if (service.deployTargetOverride !== DeployTarget.MACHINE) return settings;
	warnings.push(PROJECT_TRANSFER_WARNING.machineNotIncluded(service.name));
	return { ...settings, deployTargetOverride: null };
}
