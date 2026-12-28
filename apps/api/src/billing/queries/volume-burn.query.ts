/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FilterQuery } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { MILLISECONDS_PER_HOUR } from '@snapflow/schemas/common/constants/time.constants';
import { millisecondsBetween } from '../../common/utils/time.util';
import { MicroUsd } from '../../common/values/micro-usd.value';
import { MachineListing } from '../../marketplace/entities/machine-listing.entity';
import { MachinePriceCard } from '../../marketplace/entities/machine-price-card.entity';
import type { LinePrice } from '../../marketplace/types/pricing.types';
import { VolumeUsagePeriod } from '../../usage/entities/volume-usage-period.entity';
import { Volume } from '../../volume/entities/volume.entity';
import { volumeHourlyMicroUsd } from '../utils/funding/funding-change.util';
import {
	type VolumeRates,
	volumePriceTerms,
	volumeRates,
	volumeUsageCharge,
} from '../utils/volume-usage-charge.util';

const ACCRUING_FIELDS = [
	'paymentChannelChargeId',
	'startAt',
	'sizeGiB',
	'supplyDiskGibMonthMicroUsd',
	'priceDiskGibMonthMicroUsd',
] as const;

type AccruingVolumePeriod = Pick<
	VolumeUsagePeriod,
	(typeof ACCRUING_FIELDS)[number]
>;

export type OpenVolumeCharge = Pick<
	VolumeUsagePeriod,
	'paymentChannelChargeId'
> & { price: LinePrice };

export async function openVolumeCharges(
	manager: EntityManager,
	paymentChannelChargeIds: readonly string[],
	observedAt: Date
): Promise<OpenVolumeCharge[]> {
	if (paymentChannelChargeIds.length === 0) return [];
	return openVolumePrices(
		manager,
		{ paymentChannelChargeId: { $in: [...paymentChannelChargeIds] } },
		({ startAt }) => Math.max(0, millisecondsBetween(startAt, observedAt))
	);
}

export async function volumeHourlyBurn(
	manager: EntityManager,
	scope: FilterQuery<VolumeUsagePeriod>
): Promise<MicroUsd> {
	const prices = await openVolumePrices(
		manager,
		scope,
		() => MILLISECONDS_PER_HOUR
	);
	return MicroUsd.sum(prices.map(({ price }) => price.priceMicroUsd));
}

export async function unmeteredVolumeGiB(
	manager: EntityManager,
	volumeIds: readonly string[]
): Promise<number> {
	if (volumeIds.length === 0) return 0;
	const metered = await manager.find(
		VolumeUsagePeriod,
		{ volumeId: { $in: [...volumeIds] }, endAt: null },
		{ fields: ['volumeId'] }
	);
	const volumes = await manager.find(
		Volume,
		{
			id: {
				$in: [...volumeIds],
				$nin: metered.map(({ volumeId }) => volumeId),
			},
		},
		{ fields: ['sizeGiB'] }
	);
	return volumes.reduce((total, { sizeGiB }) => total + sizeGiB, 0);
}

export interface GrowingVolume {
	organizationId: string;
	volumeId: string;
	machineId: string;
	sizeGiB: number;
}

export async function volumeGrowthMicroUsdPerHour(
	manager: EntityManager,
	{ volumeId, machineId, sizeGiB }: GrowingVolume,
	platformFeeBasisPoints: number
): Promise<MicroUsd> {
	const period = await manager.findOne(
		VolumeUsagePeriod,
		{ volumeId, machineId, endAt: null },
		{ fields: ['supplyDiskGibMonthMicroUsd', 'priceDiskGibMonthMicroUsd'] }
	);
	const rates =
		period ??
		(await listedVolumeRates(manager, machineId, platformFeeBasisPoints));
	if (!rates) return MicroUsd.ZERO;
	return volumeHourlyMicroUsd(volumePriceTerms(rates), sizeGiB).subtract(
		await volumeHourlyBurn(manager, { volumeId })
	);
}

async function listedVolumeRates(
	manager: EntityManager,
	machineId: string,
	platformFeeBasisPoints: number
): Promise<VolumeRates | null> {
	const listing = await manager.findOne(
		MachineListing,
		{ machineId },
		{ fields: ['currentPriceCardId'] }
	);
	if (!listing?.currentPriceCardId) return null;
	const card = await manager.findOneOrFail(MachinePriceCard, {
		id: listing.currentPriceCardId,
	});
	return volumeRates(card, platformFeeBasisPoints);
}

async function openVolumePrices(
	manager: EntityManager,
	scope: FilterQuery<VolumeUsagePeriod>,
	durationMillis: (period: AccruingVolumePeriod) => number
): Promise<OpenVolumeCharge[]> {
	const periods = await manager.find(
		VolumeUsagePeriod,
		{ $and: [scope, { endAt: null }] },
		{ fields: [...ACCRUING_FIELDS] }
	);
	return periods.map((period) => ({
		paymentChannelChargeId: period.paymentChannelChargeId,
		price: volumeUsageCharge(
			volumePriceTerms(period),
			period.sizeGiB,
			BigInt(durationMillis(period))
		).price,
	}));
}
