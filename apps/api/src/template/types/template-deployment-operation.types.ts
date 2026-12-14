/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { HumanPrincipal } from '../../common/types/platform-principal.types';
import type {
	TEMPLATE_OPERATION_KIND,
	TemplateRespecReason,
} from '../enums/template-deployment-operation.enum';
import type { TemplateEffectiveResources } from '../utils/template-resources.util';

export interface TemplateRespecOperation {
	readonly kind: typeof TEMPLATE_OPERATION_KIND.RESPEC;
	readonly reason: TemplateRespecReason;
	readonly requestedBy: HumanPrincipal;
	readonly resources: TemplateEffectiveResources;
	readonly backupRequested: boolean;
	readonly startAfter: boolean;
}

export interface TemplateDeleteOperation {
	readonly kind: typeof TEMPLATE_OPERATION_KIND.DELETE;
	readonly deleteData: boolean;
}

export type TemplateDeploymentOperation =
	| TemplateRespecOperation
	| TemplateDeleteOperation;
