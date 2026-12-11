/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { text } from '../utils/environment-schemas.util';
import {
	defineEnvironment,
	environmentVariable,
} from '../utils/environment-variable.util';

const DEFAULT_TEMPLATE_IMAGE_REPOSITORY =
	'ghcr.io/snapflowio/snapflow/templates';
const IMAGE_REPOSITORY_PATTERN =
	/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::[0-9]+)?(?:\/[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*)+$/;

export const templateEnvironment = defineEnvironment(
	{
		title: 'Templates',
		description: 'Where the images of one-click templates are published',
	},
	{
		TEMPLATE_IMAGE_REPOSITORY: environmentVariable(
			text()
				.regex(IMAGE_REPOSITORY_PATTERN, 'must be a registry/repository path')
				.prefault(DEFAULT_TEMPLATE_IMAGE_REPOSITORY),
			{
				description: `Registry and repository path, without a tag, that templates built from their own image are pushed to as <repository>/<template id>:<version key>; the API imports each version from there. Default ${DEFAULT_TEMPLATE_IMAGE_REPOSITORY}.`,
			}
		),
	}
);
