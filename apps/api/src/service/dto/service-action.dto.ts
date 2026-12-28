/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { GIT_COMMIT_PATTERN } from '@snapflow/schemas/git-provider/constants/git-provider.constants';
import * as z from 'zod';

export const deployServiceSchema = contract(
	'DeployService',
	z.strictObject({
		title: z.string().optional().meta({
			description:
				'Title of the deployment; defaults to Manual deployment or Rebuild deployment',
		}),
		description: z.string().optional(),
		commit: z.string().regex(GIT_COMMIT_PATTERN).optional().meta({
			description:
				'Commit to deploy instead of the latest one of the branch; refused for services without a git source and for a rebuild',
		}),
		freshVolumes: z.boolean().optional().meta({
			description:
				'Delete the volumes of a Compose project and start with empty ones; refused for other services',
		}),
	})
);

export type DeployServiceDto = z.output<typeof deployServiceSchema>;

export const openServiceSessionSchema = contract(
	'OpenServiceSession',
	z.strictObject({
		workloadId: z.uuid().optional().meta({
			description:
				'Running replica to open, from the containers list; defaults to the first one',
		}),
	})
);

export type OpenServiceSessionDto = z.output<typeof openServiceSessionSchema>;

export const relocateEnvironmentSchema = contract(
	'RelocateEnvironment',
	z.strictObject({
		machineId: z.uuid().nullable().default(null).meta({
			description:
				'Machine to move every service of the environment to; null lets placement pick a new machine',
		}),
	})
);

export type RelocateEnvironmentDto = z.output<typeof relocateEnvironmentSchema>;
