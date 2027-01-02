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
import { int32, positiveInteger } from '../../common/dto/fields/number.field';
import { guestCapabilitySchema } from '../../workload/enums/guest-capability.enum';
import { MACHINE_CONTRACT_LIMITS } from '../constants/machine-contract.constants';
import { MACHINE_QUALIFICATION_LIMITS } from '../constants/machine-qualification.constants';
import { machineHypervisorKindSchema } from '../enums/machine-hypervisor-kind.enum';
import { machineRuntimeFeatureSchema } from '../enums/machine-runtime-feature.enum';

const machinePlatformArtifactSchema = contract(
	'MachinePlatformArtifact',
	z.strictObject({
		name: z.string().meta({
			description: 'Release child name, such as core or desktop-extension',
		}),
		digest: z.string().meta({
			description: 'Immutable OCI digest of the resolved release child',
		}),
		platform: z.string().meta({
			description: 'Resolved guest platform, such as linux/amd64',
		}),
		capabilities: z.array(guestCapabilitySchema).meta({
			description: 'Guest capabilities supplied by the bundle',
		}),
		protocolVersion: positiveInteger.meta({
			description: 'Guest control protocol implemented by this child',
		}),
	})
);

export const machineRuntimeCapabilitiesSchema = contract(
	'MachineRuntimeCapabilities',
	z.strictObject({
		hypervisorKind: machineHypervisorKindSchema.meta({
			description:
				'What isolates the workloads of the machine: virtual machines with kvm on Linux or hyper-v on Windows (beta), or containers with gvisor on a Linux server without hardware virtualization',
		}),
		hypervisorAvailable: z.boolean().meta({
			description: 'Whether the machine can start isolated workloads now',
		}),
		hypervisorVersion: z
			.string()
			.nonempty()
			.max(MACHINE_QUALIFICATION_LIMITS.HYPERVISOR_VERSION_LENGTH)
			.optional()
			.meta({
				description:
					'Cloud Hypervisor or gVisor version on Linux; the full OS build with its update revision on Windows',
			}),
		hypervisorIdentity: z.string().meta({
			description:
				'Verified SHA-256 identity of the hypervisor or gVisor binary',
		}),
		cgroupV2Available: z.boolean(),
		machineReleaseVersion: z.string(),
		machineReleaseDigest: z.string().meta({
			description: 'SHA-256 identity of the signed Snapflow release',
		}),
		controlProtocolVersion: int32.min(MINIMUM_POSITIVE_INTEGER),
		machineIdentity: z.string().meta({
			description: 'Verified SHA-256 identity of the snapflow binary',
		}),
		kernelIdentity: z.string().optional(),
		initrdIdentity: z.string().optional(),
		guestPlatforms: z.array(z.string()),
		preparedImageDigests: z.array(z.string()),
		preparedTemplateKeys: z.array(z.string()),
		guestReleaseDigest: z.string().optional().meta({
			description: 'Pinned digest of the atomic guest-platform release index',
		}),
		platformArtifacts: z.array(machinePlatformArtifactSchema),
		features: z.array(machineRuntimeFeatureSchema),
		workloadFeatures: z
			.array(
				z
					.string()
					.nonempty()
					.max(MACHINE_CONTRACT_LIMITS.maximumWorkloadFeatureLength)
			)
			.max(MACHINE_CONTRACT_LIMITS.maximumWorkloadFeatures)
			.optional()
			.meta({
				description:
					'Workload lifecycle features the machine supports, such as lifecycle-v1',
			}),
		builderImage: z.string().nonempty().meta({
			description:
				'Image the machine builds snapshots with; the API pre-warms it on the machine',
		}),
	})
);

export type MachineRuntimeCapabilitiesDto = z.output<
	typeof machineRuntimeCapabilitiesSchema
>;
