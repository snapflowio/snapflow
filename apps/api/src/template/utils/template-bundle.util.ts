/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { posix } from 'node:path';
import { ComposeSourceType } from '@snapflow/schemas/compose/enums/compose-source-type.enum';
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import { ServiceMountType } from '@snapflow/schemas/service/enums/service-mount-type.enum';
import type { ProcessedTemplate } from '@snapflow/templates';
import * as z from 'zod';
import {
	type ImportedService,
	type ServiceBundle,
	serviceBundleSchema,
} from '../../project-transfer/dto/project-bundle.dto';
import { TEMPLATE_DEPLOY } from '../constants/template.constants';
import { TEMPLATE_ERRORS } from '../exceptions/template.exception';

export interface TemplateServiceIdentity {
	templateId: string;
	name: string;
	appName: string;
}

export function templateEnv({ envs, jwtSecrets }: ProcessedTemplate): string {
	return [
		...envs,
		...jwtSecrets.map(
			({ secret }, index) =>
				`${TEMPLATE_DEPLOY.JWT_SECRET_ENV_PREFIX}${index + 1}=${secret}`
		),
	].join(TEMPLATE_DEPLOY.ENV_LINE_SEPARATOR);
}

export function templateServiceBundle(
	{ templateId, name, appName }: TemplateServiceIdentity,
	processed: ProcessedTemplate
): ServiceBundle {
	return {
		name,
		description: null,
		appName,
		resources: {
			tags: [],
			mounts: processed.mounts.map(({ filePath, content }) => ({
				type: ServiceMountType.FILE,
				filePath,
				content,
				mountPath: posix.join(TEMPLATE_DEPLOY.FILE_MOUNT_ROOT, filePath),
			})),
			ports: [],
			redirects: [],
			basicAuth: [],
			patches: [],
			maintenance: { enabled: false, html: null },
			domains: processed.domains.map(
				({ serviceName, port, host, path, stripPath }) => ({
					route: { host, port, serviceName, path, stripPath, https: true },
					generated: true,
					enabled: true,
				})
			),
		},
		configuration: {
			kind: ServiceKind.COMPOSE,
			templateId,
			settings: {},
			environment: { env: templateEnv(processed), createEnvFile: true },
			source: {
				type: ComposeSourceType.RAW,
				input: { composeFile: processed.compose },
			},
		},
	};
}

export function parseTemplateBundle(bundle: ServiceBundle): ImportedService {
	const parsed = serviceBundleSchema.safeParse(bundle);
	if (!parsed.success) {
		throw TEMPLATE_ERRORS.invalid(z.prettifyError(parsed.error));
	}
	return parsed.data;
}
