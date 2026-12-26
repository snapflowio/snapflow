/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { openAsBlob } from 'node:fs';
import { join } from 'node:path';
import { SPOT_CHECK_BENCHMARK_TOOL } from '../../constants/spot-check.constants';
import type { SpotCheckFiles } from '../../types/spot-check.types';
import { hiddenSandboxPath } from './spot-check-command.util';

type SpotCheckPlatform = (typeof SPOT_CHECK_BENCHMARK_TOOL.PLATFORMS)[number];

const SUPPORTED_PLATFORMS: ReadonlySet<string> = new Set(
	SPOT_CHECK_BENCHMARK_TOOL.PLATFORMS
);

function isSupportedPlatform(platform: string): platform is SpotCheckPlatform {
	return SUPPORTED_PLATFORMS.has(platform);
}

export function spotCheckPlatform(
	guestPlatforms: readonly string[],
	rentsGpu: boolean
): SpotCheckPlatform | null {
	return (
		guestPlatforms
			.filter(isSupportedPlatform)
			.find(
				(platform) =>
					!rentsGpu || platform === SPOT_CHECK_BENCHMARK_TOOL.GPU_PLATFORM
			) ?? null
	);
}

function toolFile(platform: SpotCheckPlatform, name: string): Promise<Blob> {
	return openAsBlob(
		join(
			import.meta.dirname,
			'..',
			SPOT_CHECK_BENCHMARK_TOOL.BUILD_DIRECTORY,
			platform,
			name
		)
	);
}

export async function spotCheckFiles(
	platform: SpotCheckPlatform,
	rentsGpu: boolean
): Promise<SpotCheckFiles> {
	const { BINARY_NAME, GPU_HELPER_NAME } = SPOT_CHECK_BENCHMARK_TOOL;
	return {
		tool: {
			path: hiddenSandboxPath(),
			content: await toolFile(platform, BINARY_NAME),
		},
		gpuHelper: rentsGpu
			? {
					path: hiddenSandboxPath(),
					content: await toolFile(platform, GPU_HELPER_NAME),
				}
			: null,
	};
}
