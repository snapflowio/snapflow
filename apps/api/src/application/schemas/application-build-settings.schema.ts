/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	buildPathField,
	buildTokenField,
} from '@snapflow/schemas/application/fields/build-setting.field';
import * as z from 'zod';

function optionalSetting(field: z.ZodType<string>) {
	return field.nullable().transform((value) => value || undefined);
}

export const applicationBuildSettingsSchema = z.object({
	buildPath: optionalSetting(buildPathField),
	dockerfile: optionalSetting(buildPathField),
	dockerContextPath: optionalSetting(buildPathField),
	dockerBuildStage: optionalSetting(buildTokenField),
	publishDirectory: optionalSetting(buildPathField),
});

export type ApplicationBuildSettings = z.output<
	typeof applicationBuildSettingsSchema
>;
