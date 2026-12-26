/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import * as z from 'zod';
import { ENCRYPTED_RECORD_KIND } from '../../infra/encryption/constants/encryption.constants';
import type { EncryptionContext } from '../../infra/encryption/schemas/encryption.schema';
import { EnvelopeEncryptionService } from '../../infra/encryption/services/envelope-encryption.service';
import {
	openText,
	sealRequiredText,
} from '../../infra/encryption/utils/sealed-text.util';
import {
	type BuildGitSource,
	type BuildSourcePatch,
	buildGitSourceSchema,
	buildSourcePatchSchema,
	type ImageBuildDefinition,
	imageBuildDefinitionSchema,
} from '../../machine/dto/contract/image-build.dto';
import type { JobResult } from '../../machine/dto/contract/job-result.dto';
import {
	type PrepareComposePayload,
	type PrepareComposeResult,
	prepareComposePayloadSchema,
	prepareComposeResultSchema,
} from '../../machine/dto/contract/prepare-compose.dto';
import type { Job } from '../entities/job.entity';
import type {
	StoredBuildInputs,
	StoredGitSource,
	StoredJobResult,
	StoredPrepareComposePayload,
} from '../types/stored-job-payload.types';

const sealedBuildInputsSchema = z.object({
	definition: imageBuildDefinitionSchema.pick({
		arguments: true,
		secrets: true,
		environmentFile: true,
	}),
	patches: z.array(buildSourcePatchSchema),
});

const sealedGitAuthenticationSchema = buildGitSourceSchema.pick({
	http: true,
});

const sealedComposeInputsSchema = prepareComposePayloadSchema.pick({
	composeFile: true,
	patches: true,
	variables: true,
	environmentFile: true,
	mountedFiles: true,
});

export type ComposeInputs = Pick<
	PrepareComposePayload,
	'git' | keyof z.infer<typeof sealedComposeInputsSchema>
>;

type StoredComposeInputs = Pick<
	StoredPrepareComposePayload,
	'git' | 'sealedInputs'
>;

export interface BuildInputs {
	definition: ImageBuildDefinition;
	git?: BuildGitSource;
	patches: BuildSourcePatch[];
}

interface BuildOwner {
	jobId: string;
	organizationId: string;
}

@Injectable()
export class JobBuildCipher {
	constructor(private readonly encryption: EnvelopeEncryptionService) {}

	seal(owner: BuildOwner, inputs: BuildInputs): StoredBuildInputs {
		const {
			arguments: buildArguments,
			secrets,
			environmentFile,
			...definition
		} = inputs.definition;
		return {
			definition,
			git: inputs.git && this.sealGit(owner, inputs.git),
			sealedInputs: this.sealed(owner, {
				definition: { arguments: buildArguments, secrets, environmentFile },
				patches: inputs.patches,
			}),
		};
	}

	open(owner: BuildOwner, stored: StoredBuildInputs): BuildInputs {
		const { definition, patches } = sealedBuildInputsSchema.parse(
			this.opened(owner, stored.sealedInputs)
		);
		return {
			definition: { ...stored.definition, ...definition },
			git: stored.git && this.openGit(owner, stored.git),
			patches,
		};
	}

	sealCompose(
		owner: BuildOwner,
		{ git, ...inputs }: ComposeInputs
	): StoredComposeInputs {
		return {
			git: git && this.sealGit(owner, git),
			sealedInputs: this.sealed(owner, inputs),
		};
	}

	openCompose(owner: BuildOwner, stored: StoredComposeInputs): ComposeInputs {
		return {
			...sealedComposeInputsSchema.parse(
				this.opened(owner, stored.sealedInputs)
			),
			git: stored.git && this.openGit(owner, stored.git),
		};
	}

	sealResult(job: Job, result: JobResult): StoredJobResult {
		const { prepareCompose, ...stored } = result;
		return prepareCompose
			? {
					...stored,
					sealedPrepareCompose: this.sealed(composeOwner(job), prepareCompose),
				}
			: stored;
	}

	openComposeResult(job: Job): PrepareComposeResult | null {
		const envelope = job.resultMetadata?.sealedPrepareCompose;
		return envelope
			? prepareComposeResultSchema.parse(
					this.opened(composeOwner(job), envelope)
				)
			: null;
	}

	private sealGit(
		owner: BuildOwner,
		{ http, ...source }: BuildGitSource
	): StoredGitSource {
		return { source, sealedAuthentication: this.sealed(owner, { http }) };
	}

	private openGit(
		owner: BuildOwner,
		{ source, sealedAuthentication }: StoredGitSource
	): BuildGitSource {
		return {
			...source,
			...sealedGitAuthenticationSchema.parse(
				this.opened(owner, sealedAuthentication)
			),
		};
	}

	private sealed(owner: BuildOwner, value: object): string {
		return sealRequiredText(
			this.encryption,
			JSON.stringify(value),
			context(owner)
		);
	}

	private opened(owner: BuildOwner, envelope: string): unknown {
		return JSON.parse(openText(this.encryption, envelope, context(owner)));
	}
}

function composeOwner({ id, payload }: Job): BuildOwner {
	const ownerId = payload?.prepareCompose?.ownerId;
	if (!ownerId) {
		throw new Error(`Job ${id} does not prepare a Compose project`);
	}
	return { jobId: id, organizationId: ownerId };
}

function context({ jobId, organizationId }: BuildOwner): EncryptionContext {
	return {
		recordKind: ENCRYPTED_RECORD_KIND.JOB_BUILD_INPUTS,
		organizationId,
		recordId: jobId,
	};
}
