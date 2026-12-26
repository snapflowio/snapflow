/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { GIT_PROVIDER_ROUTE } from '../../git-provider/constants/git-provider.constants';

export const DEPLOY_WEBHOOK_PATH = 'deploy';
export const DEPLOY_WEBHOOK_ROUTE = ':refreshToken';

export const UNPARSED_BODY_PATHS = [
	`${GIT_PROVIDER_ROUTE.CONTROLLER}/${GIT_PROVIDER_ROUTE.GITHUB_WEBHOOK}`,
] as const;

export const WEBHOOK_BODY_LIMIT = '2mb';
