/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ApplicationSourceType } from '@snapflow/schemas/application/enums/application-source-type.enum';
import { activeProviderType } from '../../git-source/utils/git-source.util';
import { BUILD_PATH_COLUMNS } from '../constants/application-source.constants';
import type { Application } from '../entities/application.entity';

export function activeBuildPath(application: Application): string | null {
	switch (application.sourceType) {
		case ApplicationSourceType.GIT:
			return application.customGitBuildPath;
		case ApplicationSourceType.DROP:
			return application.dropBuildPath;
		default: {
			const type = activeProviderType(application);
			return type && application[BUILD_PATH_COLUMNS[type]];
		}
	}
}
