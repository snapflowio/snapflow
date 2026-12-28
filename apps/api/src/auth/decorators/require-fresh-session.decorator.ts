/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SetMetadata } from '@nestjs/common';

export interface RequireFreshSessionOptions {
	allowApiKeys?: boolean;
}

export const REQUIRE_FRESH_SESSION_KEY = Symbol('require-fresh-session');

export const RequireFreshSession = (options: RequireFreshSessionOptions = {}) =>
	SetMetadata(REQUIRE_FRESH_SESSION_KEY, options);
