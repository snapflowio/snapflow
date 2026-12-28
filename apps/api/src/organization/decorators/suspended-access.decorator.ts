/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SetMetadata } from '@nestjs/common';
import type { OrganizationSuspensionKind } from '../enums/organization-suspension-kind.enum';

export const SUSPENDED_ACCESS_KEY = 'suspendedAccess';

export const SuspendedAccess = (
	...kinds: OrganizationSuspensionKind[]
): ClassDecorator & MethodDecorator => SetMetadata(SUSPENDED_ACCESS_KEY, kinds);
