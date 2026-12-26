/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomBytes } from 'node:crypto';
import { canonicalJson } from '../../../common/utils/canonical-json.util';
import {
	type BenchmarkMachinePayload,
	benchmarkMachinePayloadSchema,
} from '../../../machine/dto/contract/benchmark-payload.dto';
import {
	SPOT_CHECK,
	SPOT_CHECK_BENCHMARK_TOOL,
} from '../../constants/spot-check.constants';
import { BenchmarkProfile } from '../../enums/benchmark-profile.enum';
import type {
	SpotCheckChallenge,
	SpotCheckFiles,
	ToolboxCommand,
} from '../../types/spot-check.types';

export function hiddenVariableName(): string {
	return `${SPOT_CHECK.ENVIRONMENT_NAME_PREFIX}${randomBytes(
		SPOT_CHECK.ENVIRONMENT_NAME_BYTES
	)
		.toString('hex')
		.toUpperCase()}`;
}

export function spotCheckChallengeJson(challenge: SpotCheckChallenge): string {
	const payload: BenchmarkMachinePayload = {
		benchmarkId: challenge.id,
		nonce: challenge.nonce,
		profile: BenchmarkProfile.SPOT_CHECK,
		shape: challenge.shape,
		issuedAt: challenge.issuedAt.toISOString(),
		expiresAt: challenge.expiresAt.toISOString(),
	};
	return canonicalJson(benchmarkMachinePayloadSchema.parse(payload));
}

export function hiddenSandboxPath(): string {
	return `${SPOT_CHECK_BENCHMARK_TOOL.SANDBOX_DIRECTORY}/${hiddenVariableName().toLowerCase()}`;
}

export function spotCheckCommand(
	{ tool, gpuHelper }: SpotCheckFiles,
	variableName: string,
	challengeJson: string
): ToolboxCommand {
	const paths = [tool, gpuHelper]
		.flatMap((file) => (file ? [`"${file.path}"`] : []))
		.join(' ');
	const helperOption = gpuHelper ? ` --gpu-helper "${gpuHelper.path}"` : '';
	return {
		envs: { [variableName]: challengeJson },
		command: [
			'set -eu',
			'output="$(mktemp)"',
			'errors="$(mktemp)"',
			`trap 'rm -f ${paths} "$output" "$errors"' EXIT`,
			`chmod 0700 ${paths}`,
			`"${tool.path}" run --challenge "$${variableName}"${helperOption} >"$output" 2>"$errors" || { cat "$errors"; exit 1; }`,
			'cat "$output"',
		].join('\n'),
	};
}
