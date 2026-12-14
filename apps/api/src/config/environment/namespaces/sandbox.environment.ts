/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { PRODUCTION_ONLY } from '../../constants/deployment-environment.constants';
import { text } from '../utils/environment-schemas.util';
import {
	defineEnvironment,
	environmentVariable,
} from '../utils/environment-variable.util';

const IMAGE_REFERENCE_PATTERN =
	/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::[0-9]+)?(?:\/[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*)+(?::\w[\w.-]{0,127})?(?:@sha256:[0-9a-f]{64})?$/;

export const sandboxEnvironment = defineEnvironment(
	{
		title: 'Sandboxes',
		description: 'The image sandboxes run when they name no snapshot',
	},
	{
		DEFAULT_SANDBOX_IMAGE: environmentVariable(
			text()
				.regex(
					IMAGE_REFERENCE_PATTERN,
					'must be a registry/repository image reference with an optional tag and digest'
				)
				.optional(),
			{
				description:
					'Public image reference, with registry, that machines pull to run a sandbox that names no snapshot. Production pins it by digest; each release sets it to the sandbox image built from the same commit.',
				requiredIn: PRODUCTION_ONLY,
			}
		),
	}
);
