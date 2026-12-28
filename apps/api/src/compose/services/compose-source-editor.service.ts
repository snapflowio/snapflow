/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { COMPOSE_DEFAULTS } from '@snapflow/schemas/compose/constants/compose.constants';
import { ComposeSourceType } from '@snapflow/schemas/compose/enums/compose-source-type.enum';
import type { GitProviderType } from '@snapflow/schemas/git-provider/enums/git-provider-type.enum';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import {
	changeSource,
	disconnectGit,
	type GitSourceChange,
	GitSourceEditor,
} from '../../git-source/services/git-source-editor.service';
import { COMPOSE_PROVIDER_SOURCE_TYPES } from '../constants/compose.constants';
import type {
	SaveComposeFileDto,
	SaveComposeGitProviderSourceDto,
	SaveComposeGitSourceDto,
} from '../dto/compose-source.dto';
import type { Compose } from '../entities/compose.entity';
import { COMPOSE_ERRORS } from '../exceptions/compose.exception';
import type { ComposeRecord } from '../types/compose-project.types';
import { draftServices } from '../utils/compose-draft.util';
import { ComposeService } from './compose.service';
import { ComposeFileCipher } from './compose-file-cipher.service';

function applyGitSource(
	compose: Compose,
	sourceType: ComposeSourceType,
	composePath: string,
	apply: GitSourceChange
): void {
	compose.sourceType = sourceType;
	compose.composePath = composePath;
	apply(compose);
}

@Injectable()
export class ComposeSourceEditor {
	constructor(
		private readonly projects: ComposeService,
		private readonly files: ComposeFileCipher,
		private readonly gitSources: GitSourceEditor
	) {}

	async saveFile(
		organizationId: string,
		composeId: string,
		{ composeFile, expectedComposeFile }: SaveComposeFileDto
	): Promise<ComposeRecord> {
		draftServices(composeFile);
		return this.change(organizationId, composeId, (record) => {
			if (
				expectedComposeFile !== undefined &&
				expectedComposeFile !== this.files.open(record)
			) {
				throw COMPOSE_ERRORS.fileChanged();
			}
			this.applyFile(record, composeFile);
		});
	}

	writeFile(record: ComposeRecord, composeFile: string): void {
		draftServices(composeFile);
		changeSource(record.compose, () => this.applyFile(record, composeFile));
	}

	async writeGit(
		authContext: OrganizationAuthContext,
		record: ComposeRecord,
		input: SaveComposeGitSourceDto
	): Promise<void> {
		const apply = await this.gitSources.remote(authContext, input);
		changeSource(record.compose, () =>
			applyGitSource(
				record.compose,
				ComposeSourceType.GIT,
				input.composePath,
				apply
			)
		);
	}

	private applyFile(record: ComposeRecord, composeFile: string): void {
		record.compose.sourceType = ComposeSourceType.RAW;
		this.files.seal(record, composeFile);
	}

	async saveGitProvider(
		authContext: OrganizationAuthContext,
		composeId: string,
		type: GitProviderType,
		input: SaveComposeGitProviderSourceDto
	): Promise<ComposeRecord> {
		return this.saveGitSource(
			authContext.organizationId,
			composeId,
			COMPOSE_PROVIDER_SOURCE_TYPES[type],
			input.composePath,
			await this.gitSources.provider(authContext, type, input)
		);
	}

	async saveGit(
		authContext: OrganizationAuthContext,
		composeId: string,
		input: SaveComposeGitSourceDto
	): Promise<ComposeRecord> {
		return this.saveGitSource(
			authContext.organizationId,
			composeId,
			ComposeSourceType.GIT,
			input.composePath,
			await this.gitSources.remote(authContext, input)
		);
	}

	disconnectGit(
		organizationId: string,
		composeId: string
	): Promise<ComposeRecord> {
		return this.change(organizationId, composeId, ({ compose }) => {
			disconnectGit(compose);
			compose.composePath = COMPOSE_DEFAULTS.COMPOSE_PATH;
			if (compose.sourceType !== ComposeSourceType.RAW) {
				compose.sourceType = ComposeSourceType.GITHUB;
			}
		});
	}

	private saveGitSource(
		organizationId: string,
		composeId: string,
		sourceType: ComposeSourceType,
		composePath: string,
		apply: GitSourceChange
	): Promise<ComposeRecord> {
		return this.change(organizationId, composeId, ({ compose }) =>
			applyGitSource(compose, sourceType, composePath, apply)
		);
	}

	private change(
		organizationId: string,
		composeId: string,
		apply: (record: ComposeRecord) => void
	): Promise<ComposeRecord> {
		return this.projects.mutate(organizationId, composeId, (record) =>
			changeSource(record.compose, () => apply(record))
		);
	}
}
