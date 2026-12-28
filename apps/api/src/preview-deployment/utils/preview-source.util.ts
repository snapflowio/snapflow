/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Application } from '../../application/entities/application.entity';
import {
	type GitProviderSource,
	GitSourceKind,
} from '../../git-provider/types/git-checkout.types';
import {
	activeGitSource,
	activeProviderType,
} from '../../git-source/utils/git-source.util';
import type { PreviewDeployment } from '../entities/preview-deployment.entity';
import { PREVIEW_DEPLOYMENT_ERRORS } from '../exceptions/preview-deployment.exception';

export function previewSource(
	application: Application,
	{ gitProviderId, repository, branch, commit }: PreviewDeployment
): GitProviderSource {
	const source = activeGitSource(application);
	if (
		activeProviderType(application) === null ||
		source?.kind !== GitSourceKind.PROVIDER ||
		source.providerId !== gitProviderId ||
		source.repository.toLowerCase() !== repository.toLowerCase()
	) {
		throw PREVIEW_DEPLOYMENT_ERRORS.sourceChanged();
	}
	return { ...source, branch, revision: commit };
}
