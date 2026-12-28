/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { wrap } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { ComposeSourceType } from '@snapflow/schemas/compose/enums/compose-source-type.enum';
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { ComposeService } from '../../compose/services/compose.service';
import { ComposeFileCipher } from '../../compose/services/compose-file-cipher.service';
import { ComposeSourceEditor } from '../../compose/services/compose-source-editor.service';
import type { ComposeRecord } from '../../compose/types/compose-project.types';
import type { Service } from '../../service/entities/service.entity';
import type { ServiceCreationTarget } from '../../service/services/service.service';
import {
	type ComposeBundle,
	composeBundleSettingsSchema,
	type ImportedCompose,
	type ImportedService,
} from '../dto/project-bundle.dto';
import { exportedGitSource } from '../utils/exported-git-source.util';
import { portableSettings } from '../utils/exported-settings.util';

@Injectable()
export class ComposeTransferService {
	constructor(
		private readonly projects: ComposeService,
		private readonly sources: ComposeSourceEditor,
		private readonly files: ComposeFileCipher
	) {}

	async export(
		{ organizationId, id }: Service,
		warnings: string[]
	): Promise<ComposeBundle> {
		const record = await this.projects.findOne(organizationId, id);
		const { service, compose } = record;
		return {
			kind: ServiceKind.COMPOSE,
			templateId: compose.templateId,
			settings: composeBundleSettingsSchema.parse({
				...wrap(compose).toObject(),
				...portableSettings(service, warnings),
			}),
			environment: {
				env: this.projects.environment(record),
				createEnvFile: compose.createEnvFile,
			},
			source: this.source(record, warnings),
		};
	}

	async import(
		manager: EntityManager,
		authContext: OrganizationAuthContext,
		target: ServiceCreationTarget,
		identity: Pick<ImportedService, 'name' | 'description'>,
		{ templateId, settings, environment, source }: ImportedCompose
	): Promise<Service> {
		const record = await this.projects.add(manager, target, identity);
		record.compose.templateId = templateId;
		this.projects.applyEnvironment(record, environment);
		switch (source?.type) {
			case ComposeSourceType.RAW:
				this.sources.writeFile(record, source.input.composeFile);
				break;
			case ComposeSourceType.GIT:
				await this.sources.writeGit(authContext, record, source.input);
				break;
		}
		await this.projects.applySettings(manager, record, settings);
		await manager.flush();
		return record.service;
	}

	private source(
		record: ComposeRecord,
		warnings: string[]
	): ComposeBundle['source'] {
		const { service, compose } = record;
		if (compose.sourceType === ComposeSourceType.RAW) {
			const composeFile = this.files.open(record);
			return composeFile.trim()
				? { type: ComposeSourceType.RAW, input: { composeFile } }
				: null;
		}
		const git = exportedGitSource(compose, service.name, warnings);
		return (
			git && {
				type: ComposeSourceType.GIT,
				input: { ...git, composePath: compose.composePath },
			}
		);
	}
}
