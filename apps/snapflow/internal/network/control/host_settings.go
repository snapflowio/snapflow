// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package control

import (
	"fmt"
	"math"
	"net/netip"
	"slices"
	"strconv"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	decimalBase        = 10
	int64Bits          = 64
	kilobitsPerMegabit = 1000
	bitsPerKilobit     = 1000
)

func HostSettingsFromDocument(document *apiclient.MachineHostSettingsDocument) (state.HostSettings, error) {
	settings, err := offerSettings(document.Offer)
	if err != nil {
		return state.HostSettings{}, err
	}
	if document.MaxUnpostedMicroUsd != nil {
		limit, err := strconv.ParseInt(*document.MaxUnpostedMicroUsd, decimalBase, int64Bits)
		if err != nil {
			return state.HostSettings{}, fmt.Errorf("invalid unpaid earnings limit %q: %w", *document.MaxUnpostedMicroUsd, err)
		}
		if limit <= 0 {
			return state.HostSettings{}, fmt.Errorf("the unpaid earnings limit %d must be positive", limit)
		}
		settings.MaxUnpostedFloat = &limit
	}
	traffic, err := trafficSettings(document.Traffic)
	if err != nil {
		return state.HostSettings{}, err
	}
	settings.Traffic = &traffic
	if settings.PublicAddresses, err = publicAddresses(document.PublicAddresses); err != nil {
		return state.HostSettings{}, err
	}
	if settings.EdgeAddresses, err = publicAddresses(document.EdgeAddresses); err != nil {
		return state.HostSettings{}, err
	}
	settings.RentGPU, settings.RentGPUWhenIdle = document.RentGpu, document.RentGpuOnlyWhenIdle
	settings.StoppedGPUCards = document.StoppedGpuCards
	return settings, nil
}

func publicAddresses(values []string) ([]netip.Addr, error) {
	addresses := make([]netip.Addr, 0, len(values))
	for _, value := range values {
		address, err := netip.ParseAddr(value)
		if err != nil || !address.Is4() {
			return nil, fmt.Errorf("the host settings carry an invalid public IPv4 address %q", value)
		}
		addresses = append(addresses, address)
	}
	return addresses, nil
}

func trafficSettings(policy apiclient.MachineTrafficPolicy) (state.TrafficSettings, error) {
	upload, err := bandwidthKbps("upload", policy.UploadBandwidthLimitMbps)
	if err != nil {
		return state.TrafficSettings{}, err
	}
	download, err := bandwidthKbps("download", policy.DownloadBandwidthLimitMbps)
	if err != nil {
		return state.TrafficSettings{}, err
	}
	var machineUpload int64
	if policy.MachineUploadLimitMbps != nil {
		if machineUpload, err = bandwidthKbps("machine upload", *policy.MachineUploadLimitMbps); err != nil {
			return state.TrafficSettings{}, err
		}
	}
	counts := []int{policy.BurstMib, policy.PacketsPerSecond, policy.NewConnectionsPerSecond, policy.MaxConnections}
	if slices.ContainsFunc(counts, func(count int) bool { return count < 0 || count > math.MaxUint32 }) {
		return state.TrafficSettings{}, fmt.Errorf("the traffic policy has an out-of-range count in %v", counts)
	}
	enforcement := policy.Enforcement
	if !enforcement.Valid() {
		return state.TrafficSettings{}, fmt.Errorf("unknown traffic enforcement mode %q", enforcement)
	}
	return state.TrafficSettings{
		UploadKbps: upload, DownloadKbps: download, MachineUploadKbps: machineUpload,
		BurstMiB:                int64(policy.BurstMib),
		PacketsPerSecond:        uint32(policy.PacketsPerSecond),
		NewConnectionsPerSecond: uint32(policy.NewConnectionsPerSecond),
		MaxConnections:          uint32(policy.MaxConnections),
		Enforce:                 enforcement == apiclient.AbuseEnforcementModeEnforce,
	}, nil
}

func bandwidthKbps(direction string, megabits int) (int64, error) {
	if megabits == 0 {
		return 0, nil
	}
	kilobits := int64(megabits) * kilobitsPerMegabit
	bitsPerSecond := uint64(kilobits) * bitsPerKilobit
	if megabits < 0 || bitsPerSecond < microvm.MinimumBandwidthBPS || bitsPerSecond > microvm.MaximumBandwidthBPS {
		return 0, fmt.Errorf("the %s limit %d Mbps is outside %d to %d bps",
			direction, megabits, microvm.MinimumBandwidthBPS, microvm.MaximumBandwidthBPS)
	}
	return kilobits, nil
}

func offerSettings(offer apiclient.MachineOffer) (state.HostSettings, error) {
	vcpus, err := optionalCount("vCPU", offer.Vcpus)
	if err != nil {
		return state.HostSettings{}, err
	}
	memory, err := optionalCount("memory", offer.MemoryGiB)
	if err != nil {
		return state.HostSettings{}, err
	}
	disk, err := optionalCount("disk", offer.DiskGiB)
	if err != nil {
		return state.HostSettings{}, err
	}
	return state.HostSettings{OfferedVCPUs: vcpus, OfferedMemoryGiB: memory, OfferedDiskGiB: disk}, nil
}

func optionalCount(resource string, value *int) (*int64, error) {
	if value == nil {
		return nil, nil
	}
	if *value <= 0 {
		return nil, fmt.Errorf("the offered %s count %d must be positive", resource, *value)
	}
	count := int64(*value)
	return &count, nil
}
