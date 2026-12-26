/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { ComposeSourceType } from '@snapflow/schemas/compose/enums/compose-source-type.enum';
import { ServicePatchType } from '@snapflow/schemas/service/enums/service-patch-type.enum';
import { stringify } from 'yaml';
import { RepositoryBrowserService } from '../../git-source/services/repository-browser.service';
import { ServiceWorkloadService } from '../../service/services/runtime/service-workload.service';
import { COMPOSE_PROBLEMS } from '../constants/compose-message.constants';
import type {
	ComposeConvertedDto,
	ComposeServicesDto,
} from '../dto/compose.dto';
import { COMPOSE_ERRORS } from '../exceptions/compose.exception';
import type { ComposeRecord } from '../types/compose-project.types';
import {
	type ComposeServiceSummary,
	draftServices,
} from '../utils/compose-draft.util';
import { redactedConfig } from '../utils/compose-redaction.util';
import { ComposeService } from './compose.service';
import { ComposeFileCipher } from './compose-file-cipher.service';
import { ComposeProjectStore } from './compose-project-store.service';

@Injectable()
export class ComposeInspectionService {
	constructor(
		private readonly projects: ComposeService,
		private readonly store: ComposeProjectStore,
		private readonly files: ComposeFileCipher,
		private readonly repositories: RepositoryBrowserService,
		private readonly workloads: ServiceWorkloadService
	) {}

	async services(
		organizationId: string,
		composeId: string,
		latest: boolean
	): Promise<ComposeServicesDto> {
		const record = await this.projects.findOne(organizationId, composeId);
		if (record.compose.sourceType === ComposeSourceType.RAW) {
			return { services: draftServices(this.files.open(record)) };
		}
		const deployed = latest ? null : await this.deployedServices(composeId);
		return {
			services: deployed ?? draftServices(await this.repositoryFile(record)),
		};
	}

	async converted(
		organizationId: string,
		composeId: string
	): Promise<ComposeConvertedDto> {
		const { service } = await this.projects.findOne(organizationId, composeId);
		const [project, pod] = await Promise.all([
			this.store.deployed(service.id),
			this.workloads.currentPod(service.id),
		]);
		return {
			config: project && stringify(redactedConfig(project.config)),
			pod,
			warnings: [...(project?.warnings ?? [])],
		};
	}

	private async deployedServices(
		composeId: string
	): Promise<ComposeServiceSummary[] | null> {
		const project = await this.store.deployed(composeId);
		return (
			project &&
			Object.entries(project.config.services).map(([name, { image }]) => ({
				name,
				image: image ?? null,
			}))
		);
	}

	private async repositoryFile({
		service,
		compose: { composePath },
	}: ComposeRecord): Promise<string> {
		const { content, patch } = await this.repositories.file(
			service.organizationId,
			service.id,
			composePath,
			true
		);
		const patched =
			patch?.enabled && patch.type !== ServicePatchType.DELETE
				? patch.content
				: content;
		if (!patched) {
			throw COMPOSE_ERRORS.fileUnreadable(
				COMPOSE_PROBLEMS.fileNotText(composePath)
			);
		}
		return patched;
	}
}
