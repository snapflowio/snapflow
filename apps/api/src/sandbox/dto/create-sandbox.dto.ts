/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { safeDisplayString } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { ORGANIZATION_ARCHIVE_INTERVAL_MINUTES } from '@snapflow/schemas/sandbox/constants/sandbox.constants';
import { sandboxWorkloadSchema } from '@snapflow/schemas/sandbox/schemas/sandbox-workload.schema';
import * as z from 'zod';
import {
	int32,
	nonnegativeInteger,
} from '../../common/dto/fields/number.field';
import { boundedRecord } from '../../common/dto/fields/record.field';
import { GpuType } from '../../machine/enums/gpu-type.enum';
import { secretBindingSchema } from '../../secrets/dto/secret.dto';
import {
	VoucherSigningMode,
	voucherSigningModeSchema,
} from '../../settlement/enums/voucher-signing-mode.enum';
import { createBuildInfoSchema } from '../../snapshot/dto/create-build-info.dto';
import { EGRESS_BANDWIDTH_BPS_EXAMPLE } from '../constants/network.constants';
import {
	DEFAULT_SANDBOX_CPU,
	DEFAULT_SANDBOX_DISK_GIB,
	DEFAULT_SANDBOX_MEMORY_GIB,
	DEFAULT_SANDBOX_OS_USER,
	EXAMPLE_SANDBOX_ARCHIVE_INTERVAL_MINUTES,
	EXAMPLE_SANDBOX_AUTO_INTERVAL_MINUTES,
	MAXIMUM_ARCHIVE_INTERVAL_MINUTES,
	SANDBOX_ENV_LIMITS,
	SANDBOX_OS_USER_DESCRIPTION,
} from '../constants/sandbox.constants';
import {
	SandboxCapability,
	sandboxCapabilitySchema,
} from '../enums/sandbox-capability.enum';
import { SandboxMode, sandboxModeSchema } from '../enums/sandbox-mode.enum';
import {
	domainAllowList,
	egressBandwidthBps,
	networkAllowList,
} from './fields/network-policy.field';
import { gpuTypePreferences, sandboxGpu } from './fields/resource.field';
import { sandboxLabels } from './sandbox-labels.dto';
import { sandboxPlacementRequestSchema } from './sandbox-placement.dto';
import { sandboxVolumeSchema } from './sandbox-volume.dto';

export const createSandboxSchema = contract(
	'CreateSandbox',
	z.strictObject({
		name: safeDisplayString.optional().meta({
			description:
				'The name of the sandbox. If not provided, the sandbox ID will be used as the name',
			example: 'MySandbox',
		}),
		mode: sandboxModeSchema.meta({ example: SandboxMode.EPHEMERAL }),
		capabilities: z
			.array(sandboxCapabilitySchema)
			.optional()
			.meta({
				description:
					'Guest platform capabilities to activate. Desktop also activates developer tools.',
				example: [SandboxCapability.DESKTOP],
			}),
		snapshot: z.string().optional().meta({
			description: 'The ID or name of the snapshot used for the sandbox',
			example: 'ubuntu-4vcpu-8ram-100gb',
		}),
		user: z.string().nonempty().default(DEFAULT_SANDBOX_OS_USER).meta({
			description: SANDBOX_OS_USER_DESCRIPTION,
			example: DEFAULT_SANDBOX_OS_USER,
		}),
		env: boundedRecord(
			z.string().max(SANDBOX_ENV_LIMITS.maxValueLength),
			SANDBOX_ENV_LIMITS
		)
			.optional()
			.meta({
				description: 'Environment variables for the sandbox',
				example: { NODE_ENV: 'production' },
			}),
		workload: sandboxWorkloadSchema.optional().meta({
			description:
				'How the sandbox stops, restarts, saves and checks the readiness of its workload: stop signal and grace, restart policy, lifecycle hooks and readiness probe',
		}),
		secretEnv: z.array(secretBindingSchema).optional().meta({
			description:
				'Platform-managed secret bindings exposed as environment variables to every sandbox process. Values are resolved only for transient machine delivery.',
		}),
		labels: sandboxLabels.optional().meta({
			description: 'Labels for the sandbox',
			example: { environment: 'dev', team: 'backend' },
		}),
		networkBlockAll: z.boolean().optional().meta({
			description: 'Whether to block all network access for the sandbox',
			example: false,
		}),
		networkAllowList: networkAllowList.optional(),
		domainAllowList: domainAllowList.optional(),
		egressBandwidthBps: egressBandwidthBps.optional().meta({
			description: 'Maximum sandbox egress bandwidth in bits per second',
			example: EGRESS_BANDWIDTH_BPS_EXAMPLE,
		}),
		placement: sandboxPlacementRequestSchema.optional().meta({
			description:
				'Where the sandbox runs: pinned to one machine, or any matching machine. Defaults to the best matching machine nearest to the caller.',
		}),
		voucherSigning: voucherSigningModeSchema
			.default(VoucherSigningMode.DELEGATED)
			.meta({
				description:
					"Who signs the escrow vouchers that pay for the sandbox: delegated lets Snapflow's signer sign them within the session key your funding wallet granted it; client leaves each voucher for your SDK or agent to sign",
			}),
		cpu: nonnegativeInteger.optional().meta({
			description: `CPU cores allocated to the sandbox; the snapshot's, ${DEFAULT_SANDBOX_CPU} by default`,
			example: DEFAULT_SANDBOX_CPU,
		}),
		gpu: sandboxGpu.optional().meta({
			description: 'GPU units allocated to the sandbox',
			example: 1,
		}),
		gpuType: gpuTypePreferences.optional().meta({
			description:
				'Preferred GPU types for the sandbox as an ordered preference list — the scheduler tries each in order and pins the sandbox to the first that has capacity.',
			example: [GpuType.H100],
		}),
		memory: nonnegativeInteger.optional().meta({
			description: `Memory allocated to the sandbox in GiB; the snapshot's, ${DEFAULT_SANDBOX_MEMORY_GIB} by default`,
			example: DEFAULT_SANDBOX_MEMORY_GIB,
		}),
		disk: nonnegativeInteger.optional().meta({
			description: `Disk space allocated to the sandbox in GiB; the snapshot's, ${DEFAULT_SANDBOX_DISK_GIB} by default`,
			example: DEFAULT_SANDBOX_DISK_GIB,
		}),
		autoStopInterval: int32.optional().meta({
			description: 'Auto-stop interval in minutes (0 means disabled)',
			example: EXAMPLE_SANDBOX_AUTO_INTERVAL_MINUTES,
		}),
		autoArchiveInterval: z
			.int()
			.min(ORGANIZATION_ARCHIVE_INTERVAL_MINUTES)
			.max(MAXIMUM_ARCHIVE_INTERVAL_MINUTES)
			.optional()
			.meta({
				description:
					"Minutes the sandbox stays stopped on its machine before it is archived; 0 uses the organization's archiveAfterStoppedDays",
				example: EXAMPLE_SANDBOX_ARCHIVE_INTERVAL_MINUTES,
			}),
		autoDeleteInterval: int32.optional().meta({
			description:
				'Auto-delete interval in minutes (negative value means disabled, 0 means delete immediately upon stopping)',
			example: EXAMPLE_SANDBOX_AUTO_INTERVAL_MINUTES,
		}),
		volumes: z.array(sandboxVolumeSchema).optional().meta({
			description: 'Array of volumes to attach to the sandbox',
		}),
		buildInfo: createBuildInfoSchema.optional().meta({
			description: 'Build information for the sandbox',
		}),
		linkedSandbox: z.string().optional().meta({
			description:
				'ID or name of an existing sandbox to link the new sandbox to. The new sandbox will be scheduled on the same machine as the linked sandbox so a local network can be established between them. Linked sandboxes must use ephemeral mode and cannot themselves be linked to another sandbox.',
			example: 'sandbox123',
		}),
	})
);

export type CreateSandboxDto = z.output<typeof createSandboxSchema>;
