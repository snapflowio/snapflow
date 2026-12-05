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
import { MINIMUM_POSITIVE_INTEGER } from '../../common/constants/integer.constants';
import { int32 } from '../../common/dto/fields/number.field';
import { sha256Hex } from '../../usage/schemas/machine-usage-envelope.schema';
import { tunnelCarrierSchema } from '../enums/tunnel-carrier.enum';

const revision = int32.min(MINIMUM_POSITIVE_INTEGER);

export const machineTunnelBindingAcknowledgementSchema = contract(
	'MachineTunnelBindingAcknowledgementDto',
	z.strictObject({
		bindingId: z.uuid(),
		bindingRevision: revision,
		bindingDigest: sha256Hex,
		connectionId: z.uuid(),
		carrier: tunnelCarrierSchema,
		smoothedRttMilliseconds: z.number().nonnegative(),
		lossRatio: z.number().nonnegative().max(1),
	})
);

export type MachineTunnelBindingAcknowledgementDto = z.output<
	typeof machineTunnelBindingAcknowledgementSchema
>;

export const machineTunnelBindingAcknowledgementResponseSchema = contract(
	'MachineTunnelBindingAcknowledgementResponseDto',
	z.object({
		bindingId: z.uuid(),
		connectionId: z.uuid(),
		acceptedAt: z.iso.datetime(),
	})
);

export type MachineTunnelBindingAcknowledgementResponseDto = z.input<
	typeof machineTunnelBindingAcknowledgementResponseSchema
>;

export const machineTunnelTargetPlanAcknowledgementSchema = contract(
	'MachineTunnelTargetPlanAcknowledgementDto',
	z.strictObject({
		bindingId: z.uuid(),
		bindingRevision: revision,
		bindingDigest: sha256Hex,
		targetRevision: revision,
		targetDigest: sha256Hex,
	})
);

export type MachineTunnelTargetPlanAcknowledgementDto = z.output<
	typeof machineTunnelTargetPlanAcknowledgementSchema
>;

export const machineTunnelTargetPlanAcknowledgementResponseSchema = contract(
	'MachineTunnelTargetPlanAcknowledgementResponseDto',
	z.object({
		bindingId: z.uuid(),
		targetRevision: revision,
		acceptedAt: z.iso.datetime(),
	})
);

export type MachineTunnelTargetPlanAcknowledgementResponseDto = z.input<
	typeof machineTunnelTargetPlanAcknowledgementResponseSchema
>;
