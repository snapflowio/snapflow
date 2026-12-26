/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BUILD_LOG } from '../constants/build.constants';
import type { Build } from '../entities/build.entity';
import {
	type ServiceBuildGitSource,
	type ServiceBuildSource,
	ServiceBuildSourceKind,
} from '../types/service-build.types';
import { type CheckoutInputs, checkoutInputs } from './build-git-source.util';

interface BuildSourceInputs {
	inputs: CheckoutInputs;
	record: Pick<Build, 'sourceUrl' | 'sourceRevision'>;
	label: string;
}

export function isSourceAuthenticated(source: ServiceBuildSource): boolean {
	return (
		source.kind === ServiceBuildSourceKind.GIT &&
		source.checkout.authentication !== null
	);
}

export async function authenticatedSource(
	source: ServiceBuildSource
): Promise<ServiceBuildSource> {
	if (source.kind !== ServiceBuildSourceKind.GIT) return source;
	const { checkout } = source;
	return {
		...source,
		checkout: { ...checkout, authentication: await checkout.authenticate() },
	};
}

export function sourceIdentity(
	source: ServiceBuildSource
): BuildSourceInputs['record'] &
	Partial<Pick<ServiceBuildGitSource, 'submodules' | 'lfs'>> {
	const { record } = buildSource(source);
	if (source.kind !== ServiceBuildSourceKind.GIT) return record;
	return { ...record, submodules: source.submodules, lfs: source.lfs };
}

export function buildSource(source: ServiceBuildSource): BuildSourceInputs {
	switch (source.kind) {
		case ServiceBuildSourceKind.GIT: {
			const { url, commit } = source.checkout;
			return {
				inputs: checkoutInputs(source),
				record: { sourceUrl: url, sourceRevision: commit },
				label: BUILD_LOG.source.commit(commit),
			};
		}
		case ServiceBuildSourceKind.ARCHIVE:
			return {
				inputs: { contextHashes: [source.hash] },
				record: { sourceUrl: null, sourceRevision: source.hash },
				label: BUILD_LOG.source.archive,
			};
		case ServiceBuildSourceKind.DOCKERFILE:
			return {
				inputs: {},
				record: { sourceUrl: null, sourceRevision: null },
				label: BUILD_LOG.source.dockerfile,
			};
	}
}
