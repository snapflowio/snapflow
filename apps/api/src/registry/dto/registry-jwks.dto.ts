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
import {
	REGISTRY_JWK,
	REGISTRY_TOKEN,
} from '../constants/registry-token.constants';

const registryJsonWebKeySchema = contract(
	'RegistryJsonWebKey',
	z.object({
		kty: z.literal(REGISTRY_JWK.KEY_TYPE),
		crv: z.literal(REGISTRY_JWK.CURVE),
		alg: z.literal(REGISTRY_TOKEN.ALGORITHM),
		use: z.literal(REGISTRY_JWK.USE),
		kid: z.string().meta({ description: 'Key id carried in the token header' }),
		x: z.string().meta({ description: 'Base64url Ed25519 public key' }),
	})
);

type RegistryJsonWebKeyDto = z.input<typeof registryJsonWebKeySchema>;

export const registryJsonWebKeySetSchema = contract(
	'RegistryJsonWebKeySet',
	z.object({ keys: z.array(registryJsonWebKeySchema) })
);

export type RegistryJsonWebKeySetDto = z.input<
	typeof registryJsonWebKeySetSchema
>;

export function toRegistryJsonWebKeyDto(
	kid: string,
	x: string
): RegistryJsonWebKeyDto {
	return {
		kty: REGISTRY_JWK.KEY_TYPE,
		crv: REGISTRY_JWK.CURVE,
		alg: REGISTRY_TOKEN.ALGORITHM,
		use: REGISTRY_JWK.USE,
		kid,
		x,
	};
}
