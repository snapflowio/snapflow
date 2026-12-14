/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { buildInputValuesSchema } from '@snapflow/schemas/template/utils/build-input-values-schema.util';
import { SandboxQuoteService } from '../../sandbox/services/admission/sandbox-quote.service';
import type {
	TemplateQuoteDto,
	TemplateQuoteRequestDto,
} from '../dto/template-quote.dto';
import { parseTemplateInputValues } from '../utils/template-inputs.util';
import {
	effectiveTemplateResources,
	templateInputValuesWithDefaults,
} from '../utils/template-resources.util';
import { TemplateCatalogService } from './template-catalog.service';

function largestDefined(
	...amounts: (number | undefined)[]
): number | undefined {
	const defined = amounts.filter((amount) => amount !== undefined);
	return defined.length === 0 ? undefined : Math.max(...defined);
}

@Injectable()
export class TemplateQuoteService {
	constructor(
		private readonly catalog: TemplateCatalogService,
		private readonly quotes: SandboxQuoteService
	) {}

	async quote(
		templateId: string,
		request: TemplateQuoteRequestDto,
		organizationId: string,
		callerAddress: string | undefined
	): Promise<TemplateQuoteDto> {
		const {
			version: { manifest, versionKey },
		} = await this.catalog.resolve(templateId);
		const values = parseTemplateInputValues(
			buildInputValuesSchema(manifest).partial(),
			request.inputs
		);
		const resources = effectiveTemplateResources(
			manifest,
			templateInputValuesWithDefaults(manifest, values),
			request.resources
		);
		const minimumGpuMemoryGiB = largestDefined(
			request.placement.minimumGpuMemoryGiB,
			resources.minimumGpuMemoryGiB
		);
		const quote = await this.quotes.quote(
			{
				cpu: resources.cpu,
				memory: resources.memoryGiB,
				disk: resources.diskGiB,
				gpu: resources.gpu,
				placement:
					minimumGpuMemoryGiB === undefined
						? request.placement
						: { ...request.placement, minimumGpuMemoryGiB },
				workloadLifecycle: true,
			},
			organizationId,
			callerAddress
		);
		return { versionKey, resources, quote };
	}
}
