/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { TemplateExposureField } from '@snapflow/schemas/template/enums/template-exposure-field.enum';
import type { TemplateInputValues } from '@snapflow/schemas/template/schemas/template-requests.schema';
import type { SecretBindingDto } from '../../secrets/dto/secret.dto';
import type { TemplateEffectiveResources } from '../utils/template-resources.util';

export type TemplateExposureValues = Readonly<
	Partial<Record<TemplateExposureField, string>>
>;

export interface TemplateValueContext {
	readonly inputs: TemplateInputValues;
	readonly secretIds: ReadonlyMap<string, string>;
	readonly acceptedLicences: ReadonlySet<string>;
	readonly deployment: Readonly<{ id: string; name: string; address: string }>;
	readonly edgePublicIpv4: string | undefined;
	readonly sandboxId: string;
	readonly resources: TemplateEffectiveResources;
	readonly exposures: ReadonlyMap<string, TemplateExposureValues>;
}

export interface TemplateRuntimeValues {
	readonly env: Record<string, string>;
	readonly secretEnv: SecretBindingDto[];
	readonly command?: string[];
}
