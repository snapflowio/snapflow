/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ApplicationSourceType } from '@snapflow/schemas/application/enums/application-source-type.enum';
import { BuildType } from '@snapflow/schemas/application/enums/build-type.enum';
import type { Application } from '../entities/application.entity';

export function effectiveBuildType({
	sourceType,
	buildType,
}: Pick<Application, 'sourceType' | 'buildType'>): BuildType {
	return sourceType === ApplicationSourceType.DOCKERFILE
		? BuildType.DOCKERFILE
		: buildType;
}
