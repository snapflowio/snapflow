/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { HumanPrincipal } from '../../common/types/platform-principal.types';
import type { TemplateSecretOrigin } from '../enums/template-secret-origin.enum';

export interface TemplateProvisioningTarget {
	readonly organizationId: string;
	readonly deploymentId: string;
	readonly slug: string;
	readonly principal: HumanPrincipal;
}

export interface TemplateProvisionedSecret {
	readonly inputName: string;
	readonly secretId: string;
	readonly origin: TemplateSecretOrigin;
}

export interface TemplateProvisionedVolume {
	readonly name: string;
	readonly volumeId: string;
	readonly mountPath: string;
}
