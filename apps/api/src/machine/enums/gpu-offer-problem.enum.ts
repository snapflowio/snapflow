/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';

export enum GpuOfferProblem {
	UNSUPPORTED_MODEL = 'unsupported_model',
	MIXED_MODELS = 'mixed_models',
}

export const gpuOfferProblemSchema = contract(
	'GpuOfferProblem',
	z.enum(GpuOfferProblem).meta({
		description:
			'unsupported_model: a card is not in the GPU catalog. mixed_models: the cards are not all the same model. The machine is offered without GPUs either way',
	})
);
