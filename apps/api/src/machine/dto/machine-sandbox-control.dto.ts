/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { queryInteger } from '@snapflow/schemas/common/fields/query.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { MINIMUM_POSITIVE_INTEGER } from '../../common/constants/integer.constants';
import { MACHINE_OBSERVED_STATUS_LIMITS } from '../constants/machine-desired-state.constants';

export const machineSandboxDesiredStateSchema = contract(
	'MachineSandboxDesiredStateDto',
	z.object({
		digest: z.string().meta({
			description: 'Lowercase hexadecimal SHA-256 of the document',
		}),
		document: z.string().meta({
			description: 'Proto3 JSON of machine.v1alpha1.MachineDesiredState',
		}),
	})
);

export type MachineSandboxDesiredStateDto = z.input<
	typeof machineSandboxDesiredStateSchema
>;

export const machineObservedStatusReportSchema = contract(
	'MachineObservedStatusReportDto',
	z.strictObject({
		report: z
			.string()
			.max(MACHINE_OBSERVED_STATUS_LIMITS.maximumDocumentLength)
			.meta({
				description:
					'Proto3 JSON of machine.v1alpha1.SandboxObservedStatusReport',
			}),
	})
);

export type MachineObservedStatusReportDto = z.output<
	typeof machineObservedStatusReportSchema
>;

export const machineObservedStatusResultSchema = contract(
	'MachineObservedStatusResultDto',
	z.object({
		result: z.string().meta({
			description:
				'Proto3 JSON of machine.v1alpha1.SandboxObservedStatusReportResult',
		}),
	})
);

export type MachineObservedStatusResultDto = z.input<
	typeof machineObservedStatusResultSchema
>;

export const machineSandboxSecretsQuerySchema = z.strictObject({
	assignmentGeneration: queryInteger()
		.min(MINIMUM_POSITIVE_INTEGER)
		.meta({ description: 'Assignment generation the machine converges' }),
	specGeneration: queryInteger()
		.min(MINIMUM_POSITIVE_INTEGER)
		.meta({ description: 'Spec generation the machine converges' }),
});

export type MachineSandboxSecretsQueryDto = z.output<
	typeof machineSandboxSecretsQuerySchema
>;

export const machineSandboxSecretsSchema = contract(
	'MachineSandboxSecretsDto',
	z.object({
		secrets: z.string().meta({
			description: 'Proto3 JSON of machine.v1alpha1.SandboxSecrets',
		}),
	})
);

export type MachineSandboxSecretsDto = z.input<
	typeof machineSandboxSecretsSchema
>;
