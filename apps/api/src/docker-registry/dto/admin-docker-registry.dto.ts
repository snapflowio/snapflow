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
	registryName,
	registryPassword,
	registryProject,
	registryUrl,
	registryUsername,
} from './fields/registry.field';

const adminDockerRegistryFields = z.strictObject({
	name: registryName,
	url: registryUrl,
	username: registryUsername.nonempty(),
	password: registryPassword.nonempty(),
	project: registryProject,
});

export const adminCreateDockerRegistrySchema = contract(
	'AdminCreateDockerRegistry',
	adminDockerRegistryFields
);

export type AdminCreateDockerRegistryDto = z.output<
	typeof adminCreateDockerRegistrySchema
>;

export const adminUpdateDockerRegistrySchema = contract(
	'AdminUpdateDockerRegistry',
	adminDockerRegistryFields.extend({
		password: registryPassword
			.nonempty()
			.optional()
			.meta({ description: 'New password; omit to keep it' }),
	})
);

export type AdminUpdateDockerRegistryDto = z.output<
	typeof adminUpdateDockerRegistrySchema
>;
