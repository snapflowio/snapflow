/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { defaultKeyHasher } from '@better-auth/api-key';
import { EntityManager } from '@mikro-orm/postgresql';
import { ConflictException, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { API_KEY_CONFIG_ID } from '../../../auth/constants/api-key.constants';
import { MachineEnrollmentKeyErrorCode } from '../../../auth/constants/machine-enrollment-key.constants';
import { ApiKey } from '../../../auth/entities/api-key.entity';
import { MachineEnrollmentKeyService } from '../../../auth/services/machine-enrollment-key.service';
import { CommonErrorCode } from '../../../common/enums/common-error-code.enum';
import { apiError } from '../../../common/utils/error/api-error.util';
import { isUniqueViolation } from '../../../common/utils/error/database-error.util';
import { OrganizationService } from '../../../organization/services/organization.service';
import { lockOrganizationAdmission } from '../../../placement/utils/organization-admission.util';
import type {
	EnrollMachineDto,
	MachineEnrollmentDto,
} from '../../dto/machine-enrollment.dto';
import { Machine } from '../../entities/machine.entity';
import { MachineHostKey } from '../../entities/machine-host-key.entity';
import { MachineLocationService } from '../connection/machine-location.service';
import { MachineRegistrationService } from '../connection/machine-registration.service';

const KeyUsedResponseSchema = z.object({
	code: z.literal(MachineEnrollmentKeyErrorCode.KEY_USED),
});

type VerifiedEnrollment = Awaited<
	ReturnType<MachineRegistrationService['checkProof']>
>;

function isKeyUsed(error: unknown): boolean {
	return (
		error instanceof ConflictException &&
		KeyUsedResponseSchema.safeParse(error.getResponse()).success
	);
}

@Injectable()
export class MachineEnrollmentService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly enrollmentKeys: MachineEnrollmentKeyService,
		private readonly registrations: MachineRegistrationService,
		private readonly organizations: OrganizationService,
		private readonly machineLocation: MachineLocationService
	) {}

	async enroll(
		input: EnrollMachineDto,
		address: string | undefined
	): Promise<MachineEnrollmentDto> {
		const proof = await this.registrations.checkProof(
			this.entityManager,
			input
		);
		let key: Awaited<ReturnType<MachineEnrollmentKeyService['verify']>>;
		try {
			key = await this.enrollmentKeys.verify(input.token);
		} catch (error) {
			const completed = isKeyUsed(error)
				? await this.completedEnrollment(input.token, proof)
				: null;
			if (completed) return completed;
			throw error;
		}
		await this.machineLocation.assertEnrollmentAllowed(
			key.organizationId,
			address
		);
		await this.registrations.assertHardwareAllowed(
			this.entityManager.fork(),
			input.inventory,
			key.id
		);
		let enrollment: MachineEnrollmentDto;
		try {
			enrollment = await this.entityManager
				.fork()
				.transactional(async (manager) => {
					await lockOrganizationAdmission(
						manager,
						this.organizations,
						key.organizationId
					);
					await this.enrollmentKeys.spend(manager, key.id);
					return this.registrations.register(manager, {
						...proof,
						organizationId: key.organizationId,
						enrollmentKeyId: key.id,
						address,
					});
				});
		} catch (error) {
			if (isUniqueViolation(error)) {
				throw new ConflictException(
					apiError(
						CommonErrorCode.OPERATION_IN_PROGRESS,
						'This machine is already being enrolled. Wait for that enrollment to finish.'
					),
					{ cause: error }
				);
			}
			throw error;
		}
		return enrollment;
	}

	private async completedEnrollment(
		token: string,
		proof: VerifiedEnrollment
	): Promise<MachineEnrollmentDto | null> {
		const manager = this.entityManager.fork();
		const key = await manager.findOne(
			ApiKey,
			{
				key: await defaultKeyHasher(token),
				configId: API_KEY_CONFIG_ID.MACHINE_ENROLLMENT,
			},
			{ fields: ['id'] }
		);
		if (!key) return null;
		const machine = await manager.findOne(
			Machine,
			{ enrollmentKeyId: key.id, identityKeyId: proof.identity.keyId },
			{ fields: ['id', 'organizationId'] }
		);
		if (!machine) return null;
		const hostKey = await manager.findOne(
			MachineHostKey,
			{
				address: proof.hostAddress,
				machineId: machine.id,
				retiredAt: null,
			},
			{ fields: ['address'] }
		);
		if (!hostKey) return null;
		return {
			machineId: machine.id,
			organizationId: machine.organizationId,
			hostAddress: proof.hostAddress,
		};
	}
}
