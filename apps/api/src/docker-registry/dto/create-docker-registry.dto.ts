/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import {
	publicRegistryUrl,
	registryName,
	registryPassword,
	registryProject,
	registryUsername,
} from './fields/registry.field';

export const createDockerRegistryFields = z.strictObject({
	name: registryName,
	url: publicRegistryUrl,
	username: registryUsername,
	password: registryPassword,
	project: registryProject,
});

export const createDockerRegistrySchema = contract(
	'CreateDockerRegistry',
	createDockerRegistryFields
);

export type CreateDockerRegistryDto = z.output<
	typeof createDockerRegistrySchema
>;
