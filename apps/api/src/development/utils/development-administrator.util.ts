/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FirstAdministrator } from '../../auth/services/administrator-bootstrap.service';
import { DEVELOPMENT_ADMINISTRATOR } from '../constants/development-seed.constants';

export function developmentAdministrator(
	email: string | undefined
): FirstAdministrator {
	return {
		name: DEVELOPMENT_ADMINISTRATOR.name,
		email: email ?? DEVELOPMENT_ADMINISTRATOR.email,
	};
}
