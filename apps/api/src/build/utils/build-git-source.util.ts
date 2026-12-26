/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { BuildGitSource } from '../../machine/dto/contract/image-build.dto';
import type { ImageBuildRequest } from '../../machine-job/services/machine-job-dispatch.service';
import type { ServiceBuildGitSource } from '../types/service-build.types';

export type CheckoutInputs = Pick<ImageBuildRequest, 'git' | 'contextHashes'>;

export function checkoutInputs(source: ServiceBuildGitSource): CheckoutInputs {
	const { archiveHash } = source.checkout;
	return archiveHash
		? { contextHashes: [archiveHash] }
		: { git: buildGitSource(source) };
}

function buildGitSource({
	checkout: { url, commit, authentication },
	submodules,
	lfs,
}: ServiceBuildGitSource): BuildGitSource {
	const source: BuildGitSource = { url, commit, submodules, lfs };
	if (!authentication) return source;
	const { username, password, expiresAt } = authentication;
	return {
		...source,
		http: { username, password, expiresAt: expiresAt.toISOString() },
	};
}
