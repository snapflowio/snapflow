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
	sealText,
} from '../../infra/encryption/utils/sealed-text.util';
import type { WorkloadCommand } from '../../machine/dto/contract/command-job-payload.dto';
import type { StoredWorkloadCommand } from '../types/stored-job-payload.types';

const commandEnvSchema = z.record(z.string(), z.string());

interface CommandWorkload {
	id: string;
	organizationId: string;
}

@Injectable()
export class JobCommandCipher {
	constructor(private readonly encryption: EnvelopeEncryptionService) {}

	seal(
		workload: CommandWorkload,
		{ env = {}, ...command }: WorkloadCommand
	): StoredWorkloadCommand {
		return {
			...command,
			organizationId: workload.organizationId,
			sealedEnv:
				Object.keys(env).length > 0
					? sealText(this.encryption, JSON.stringify(env), context(workload))
					: null,
		};
	}

	open(
		workloadId: string,
		{ organizationId, sealedEnv, ...command }: StoredWorkloadCommand
	): WorkloadCommand {
		if (sealedEnv === null) return command;
		const env = openText(
			this.encryption,
			sealedEnv,
			context({ id: workloadId, organizationId })
		);
		return { ...command, env: commandEnvSchema.parse(JSON.parse(env)) };
	}
}

function context(workload: CommandWorkload): EncryptionContext {
	return {
		recordKind: ENCRYPTED_RECORD_KIND.JOB_COMMAND_ENV,
		organizationId: workload.organizationId,
		recordId: workload.id,
	};
}
