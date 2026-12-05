/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsInt, IsOptional, Min } from 'class-validator';
import { CursorPageDto } from '../../common/dto/cursor-page.dto';
import { LocationBridgeDto } from '../../location/dto/location.bridge';
import {
	type LocationDto,
	toLocationDto,
} from '../../location/dto/location.dto';
import type { Machine } from '../../machine/entities/machine.entity';
import { GpuType } from '../../machine/enums/gpu-type.enum';
import { BenchmarkState } from '../../verification/enums/benchmark-state.enum';
import type { MachineListing } from '../entities/machine-listing.entity';
import { ListingState } from '../enums/listing-state.enum';
import { ListingVisibility } from '../enums/listing-visibility.enum';
import { MachineCategory } from '../enums/machine-category.enum';
import { MachineTier } from '../enums/machine-tier.enum';
import type { MachineUtilization } from '../queries/machine-utilization.query';
import { PriceCardDto } from './price-card.dto';

const MONTHLY_TRAFFIC_CAP_MINIMUM_GB = 1;

@ApiSchema({ name: 'HostMachineListing' })
export class HostMachineListingDto {
	@ApiProperty({ enum: ListingState, enumName: 'ListingState' })
	state: ListingState;
	@ApiProperty({ enum: ListingVisibility, enumName: 'ListingVisibility' })
	visibility: ListingVisibility;
	@ApiProperty({ description: 'Send as If-Match to change the listing' })
	version: number;
	@ApiProperty({ type: String, format: 'uuid', nullable: true })
	currentPriceCardId: string | null;
	@ApiProperty({ description: 'Rent the machine only to GPU sandboxes' })
	gpuOnly: boolean;
	@ApiProperty({
		description:
			'Let interruptible sandboxes use idle capacity; they stop when on-demand sandboxes need it',
	})
	interruptibleEnabled: boolean;
	@ApiProperty({
		type: Number,
		nullable: true,
		description:
			'Monthly traffic cap, GB, after which the machine takes no new sandboxes',
	})
	monthlyTrafficCapGb: number | null;
	@ApiProperty({ type: String, format: 'date-time', nullable: true })
	trafficCapReachedAt: Date | null;
	@ApiProperty({
		type: String,
		nullable: true,
		description:
			'Calendar month, YYYY-MM in UTC, of the traffic counter the cap is checked against',
	})
	trafficMonth: string | null;
	@ApiProperty({
		type: String,
		nullable: true,
		description:
			'Bytes the machine reported for trafficMonth; the cap compares it with monthlyTrafficCapGb in decimal GB',
	})
	trafficBytes: string | null;
	@ApiProperty({ type: String, format: 'date-time' }) updatedAt: Date;

	static from(listing: MachineListing): HostMachineListingDto {
		return {
			state: listing.state,
			visibility: listing.visibility,
			version: listing.version,
			currentPriceCardId: listing.currentPriceCardId,
			gpuOnly: listing.gpuOnly,
			interruptibleEnabled: listing.interruptibleEnabled,
			monthlyTrafficCapGb: listing.monthlyTrafficCapGb,
			trafficCapReachedAt: listing.trafficCapReachedAt,
			trafficMonth: listing.trafficMonth,
			trafficBytes: listing.trafficBytes,
			updatedAt: listing.updatedAt,
		};
	}
}

interface HostMachineParts {
	machine: Machine;
	listing: MachineListing;
	currentPriceCard: PriceCardDto | null;
	latestBenchmarkState: BenchmarkState | null;
	utilization: MachineUtilization;
}

@ApiSchema({ name: 'MachineUtilization' })
export class MachineUtilizationDto {
	@ApiProperty({
		type: Number,
		nullable: true,
		description:
			'Share of listed capacity rented in the last 7 days (GPUs for GPU machines, vCPUs otherwise), basis points; null when not listed',
	})
	lastWeekBasisPoints: number | null;

	@ApiProperty({
		type: Number,
		nullable: true,
		description:
			'Share of listed capacity rented in the last 30 days, basis points; null when not listed',
	})
	lastMonthBasisPoints: number | null;
}

@ApiSchema({ name: 'HostMachine' })
export class HostMachineDto {
	@ApiProperty({ format: 'uuid' }) machineId: string;
	@ApiProperty() name: string;
	@ApiProperty({ type: LocationBridgeDto, nullable: true })
	location: LocationDto | null;
	@ApiProperty({ enum: MachineTier, enumName: 'MachineTier' })
	tier: MachineTier;
	@ApiProperty({ type: [String] }) tierReasons: string[];
	@ApiProperty({
		enum: MachineCategory,
		enumName: 'MachineCategory',
		nullable: true,
	})
	category: MachineCategory | null;
	@ApiProperty({ type: String, nullable: true }) cpuModel: string | null;
	@ApiProperty({ type: Number, nullable: true }) vcpu: number | null;
	@ApiProperty({ type: Number, nullable: true }) memoryGiB: number | null;
	@ApiProperty({ type: Number, nullable: true }) diskGiB: number | null;
	@ApiProperty({ enum: GpuType, enumName: 'GpuType', nullable: true })
	gpuType: GpuType | null;
	@ApiProperty() gpuCount: number;
	@ApiProperty() gpuMemoryGiB: number;
	@ApiProperty({ type: String, format: 'date-time', nullable: true })
	measuredAt: Date | null;
	@ApiProperty({
		enum: BenchmarkState,
		enumName: 'BenchmarkState',
		nullable: true,
	})
	latestBenchmarkState: BenchmarkState | null;
	@ApiProperty() fingerprintConflict: boolean;
	@ApiProperty({ type: String, format: 'date-time', nullable: true })
	listedSince: Date | null;
	@ApiProperty({ type: String, format: 'date-time', nullable: true })
	restrictedAt: Date | null;
	@ApiProperty({ type: String, nullable: true })
	restrictionReason: string | null;
	@ApiProperty({ type: HostMachineListingDto })
	listing: HostMachineListingDto;
	@ApiProperty({ type: PriceCardDto, nullable: true })
	currentPriceCard: PriceCardDto | null;
	@ApiProperty({ type: MachineUtilizationDto })
	utilization: MachineUtilizationDto;

	static from(parts: HostMachineParts): HostMachineDto {
		const { machine } = parts;
		return {
			machineId: machine.id,
			name: machine.name,
			location: toLocationDto(machine),
			tier: machine.tier,
			tierReasons: machine.tierReasons,
			category: machine.category,
			cpuModel: machine.cpuModel,
			vcpu: machine.measuredVcpu,
			memoryGiB: machine.measuredMemoryGib,
			diskGiB: machine.measuredDiskGib,
			gpuType: machine.gpuType,
			gpuCount: machine.gpuCount,
			gpuMemoryGiB: machine.gpuMemoryGib,
			measuredAt: machine.measuredAt,
			latestBenchmarkState: parts.latestBenchmarkState,
			fingerprintConflict: machine.fingerprintConflict,
			listedSince: machine.listedSince,
			restrictedAt: machine.restrictedAt,
			restrictionReason: machine.restrictionReason,
			listing: HostMachineListingDto.from(parts.listing),
			currentPriceCard: parts.currentPriceCard,
			utilization: parts.utilization,
		};
	}
}

@ApiSchema({ name: 'HostMachinePage' })
export class HostMachinePageDto extends CursorPageDto<HostMachineDto> {
	@ApiProperty({ type: HostMachineDto, isArray: true })
	declare items: HostMachineDto[];
}

@ApiSchema({ name: 'UpdateMachineListing' })
export class UpdateMachineListingDto {
	@ApiProperty({ enum: ListingState, enumName: 'ListingState' })
	@IsEnum(ListingState)
	state: ListingState;

	@ApiProperty({ enum: ListingVisibility, enumName: 'ListingVisibility' })
	@IsEnum(ListingVisibility)
	visibility: ListingVisibility;

	@ApiPropertyOptional({
		description: 'Rent the machine only to sandboxes that use its GPUs',
	})
	@IsOptional()
	@IsBoolean()
	gpuOnly?: boolean;

	@ApiPropertyOptional({
		description:
			'Let interruptible sandboxes use idle capacity; they stop when on-demand sandboxes need it',
	})
	@IsOptional()
	@IsBoolean()
	interruptibleEnabled?: boolean;

	@ApiPropertyOptional({
		type: Number,
		nullable: true,
		minimum: MONTHLY_TRAFFIC_CAP_MINIMUM_GB,
		description:
			'Monthly traffic cap, GB, after which the machine takes no new sandboxes; null removes it',
	})
	@IsOptional()
	@IsInt()
	@Min(MONTHLY_TRAFFIC_CAP_MINIMUM_GB)
	monthlyTrafficCapGb?: number | null;
}
