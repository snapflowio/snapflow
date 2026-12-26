/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import {
	type Blueprint,
	type ProcessedTemplate,
	processTemplate,
	TemplateError,
} from '@snapflow/templates';
import { EnvVarAccessService } from '../../auth/services/env-var-access.service';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { ComposeService } from '../../compose/services/compose.service';
import type { ComposeRecord } from '../../compose/types/compose-project.types';
import { DomainHostService } from '../../domain/services/domain-host.service';
import { EnvironmentService } from '../../environment/services/environment.service';
import type { ProjectScope } from '../../organization/utils/project-scope.util';
import { ServiceBundleWriter } from '../../project-transfer/services/service-bundle-writer.service';
import { buildAppName } from '../../service/utils/naming/app-name.util';
import { TEMPLATE_DEPLOY } from '../constants/template.constants';
import type { DeployTemplateDto } from '../dto/template.dto';
import { TEMPLATE_ERRORS } from '../exceptions/template.exception';
import {
	parseTemplateBundle,
	templateEnv,
	templateServiceBundle,
} from '../utils/template-bundle.util';
import { freeServiceName } from '../utils/template-service-name.util';
import { TemplateCatalogService } from './template-catalog.service';

@Injectable()
export class TemplateDeployService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly catalog: TemplateCatalogService,
		private readonly hosts: DomainHostService,
		private readonly environments: EnvironmentService,
		private readonly envVars: EnvVarAccessService,
		private readonly writer: ServiceBundleWriter,
		private readonly composeProjects: ComposeService
	) {}

	async deploy(
		authContext: OrganizationAuthContext,
		templateId: string,
		{ environmentId, name }: DeployTemplateDto,
		scope: ProjectScope
	): Promise<ComposeRecord> {
		const { blueprint } = this.catalog.require(templateId);
		const appName = buildAppName(name ?? blueprint.meta.name);
		const processed = await this.process(blueprint, appName);
		await this.envVars.assertSecretsUsable(
			authContext,
			[],
			[templateEnv(processed)]
		);
		const service = await this.entityManager.transactional(async (manager) => {
			const environment = await this.environments.requireInScope(
				manager,
				authContext.organizationId,
				environmentId,
				scope
			);
			const bundle = parseTemplateBundle(
				templateServiceBundle(
					{
						templateId,
						appName,
						name:
							name ??
							(await freeServiceName(
								manager,
								environment.id,
								blueprint.meta.name
							)),
					},
					processed
				)
			);
			const warnings: string[] = [];
			const created = await this.writer.write(
				{ manager, authContext, tagIds: new Map(), warnings },
				environment,
				bundle
			);
			if (warnings.length > 0)
				throw TEMPLATE_ERRORS.invalid(
					warnings.join(TEMPLATE_DEPLOY.MESSAGE_SEPARATOR)
				);
			return created;
		});
		return this.composeProjects.findOne(authContext.organizationId, service.id);
	}

	private async process(
		blueprint: Blueprint,
		appName: string
	): Promise<ProcessedTemplate> {
		try {
			return await processTemplate(blueprint, {
				generateDomain: () => this.hosts.generate({ appName }),
			});
		} catch (error) {
			if (error instanceof TemplateError) {
				throw TEMPLATE_ERRORS.invalid(error.message);
			}
			throw error;
		}
	}
}
