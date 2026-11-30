/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
	MachineRestrictionReason,
	MachineTrustStage,
} from '../../billing/constants/machine-trust.constants';

export class MachineTrustDto {
	@ApiProperty() machineId: string;
	@ApiProperty() qualified: boolean;
	@ApiProperty({
		enum: Object.values(MachineTrustStage),
		enumName: 'MachineTrustStage',
	})
	trustStage: MachineTrustStage;
	@ApiProperty({
		description:
			'Lower confidence bound of the decayed success share, in basis points',
	})
	reliabilityBasisPoints: number;
	@ApiProperty({
		description:
			'Recent health the trust circuit breaker restricts below, in basis points',
	})
	healthBasisPoints: number;
	@ApiProperty({
		description:
			"Share of the machine's billed compute its signed receipts attested, in basis points",
	})
	attestationBasisPoints: number;
	@ApiProperty({
		description:
			'Decayed share of time the platform saw the machine online, in basis points',
	})
	uptimeBasisPoints: number;
	@ApiProperty({
		description:
			'Window events the platform observed itself rather than the machine reported',
	})
	platformObservedEventCount: number;
	@ApiProperty() successfulSamples: number;
	@ApiProperty() machineAttributableFailures: number;
	@ApiProperty() unattributedFailureCount: number;
	@ApiProperty({
		description:
			'Billing lines quarantined from billing because evidence the machine signed failed audit',
	})
	quarantinedLineCount: number;
	@ApiProperty({
		description: 'Workloads the machine is kept off after failing them',
	})
	excludedWorkloadCount: number;
	@ApiPropertyOptional({
		nullable: true,
		enum: Object.values(MachineRestrictionReason),
		enumName: 'MachineRestrictionReason',
	})
	restrictionReason: MachineRestrictionReason | null;
	@ApiPropertyOptional({ nullable: true, type: String })
	restrictedUntil: string | null;
	@ApiPropertyOptional({ nullable: true, type: String })
	probationEndsAt: string | null;
	@ApiProperty() relapseCount: number;
	@ApiProperty({ type: [String] }) qualificationReasons: string[];
	@ApiPropertyOptional({ nullable: true, type: String })
	qualificationExpiresAt: string | null;
}
