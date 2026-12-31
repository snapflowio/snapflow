// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package state

import (
	"errors"
	"fmt"
	"log/slog"
	"net/netip"
	"path/filepath"
)

const (
	hostSettingsFilename = "host-settings.json"
	hostSettingsFileMode = 0o600
	maximumSettingsBytes = 16 * 1024
)

type HostSettings struct {
	OfferedVCPUs     *int64           `json:"offeredVcpus,omitempty"`
	OfferedMemoryGiB *int64           `json:"offeredMemoryGib,omitempty"`
	OfferedDiskGiB   *int64           `json:"offeredDiskGib,omitempty"`
	MaxUnpostedFloat *int64           `json:"maxUnpostedFloat,omitempty"`
	Traffic          *TrafficSettings `json:"traffic,omitempty"`
	PublicAddresses  []netip.Addr     `json:"publicAddresses,omitempty"`
	EdgeAddresses    []netip.Addr     `json:"edgeAddresses,omitempty"`
	RentGPU          bool             `json:"rentGpu,omitempty"`
	RentGPUWhenIdle  bool             `json:"rentGpuOnlyWhenIdle,omitempty"`
	StoppedGPUCards  []string         `json:"stoppedGpuCards,omitempty"`
}

type TrafficSettings struct {
	UploadKbps              int64  `json:"uploadKbps"`
	DownloadKbps            int64  `json:"downloadKbps"`
	MachineUploadKbps       int64  `json:"machineUploadKbps,omitempty"`
	BurstMiB                int64  `json:"burstMib"`
	PacketsPerSecond        uint32 `json:"packetsPerSecond"`
	NewConnectionsPerSecond uint32 `json:"newConnectionsPerSecond"`
	MaxConnections          uint32 `json:"maxConnections"`
	Enforce                 bool   `json:"enforce"`
}

func SaveHostSettings(stateDirectory string, settings HostSettings) error {
	err := WriteJSONFile(
		filepath.Join(stateDirectory, hostSettingsFilename), settings, directoryMode, hostSettingsFileMode,
	)
	if err != nil {
		return fmt.Errorf("save the host settings: %w", err)
	}
	return nil
}

func LoadHostSettings(stateDirectory string) (HostSettings, error) {
	var settings HostSettings
	_, err := ReadJSONFile(filepath.Join(stateDirectory, hostSettingsFilename), maximumSettingsBytes, &settings)
	if errors.Is(err, errUndecodable) {
		slog.Warn("Ignoring stored host settings this release cannot read; the next settings from Snapflow replace them",
			"error", err)
		return HostSettings{}, nil
	}
	if err != nil {
		return HostSettings{}, fmt.Errorf("load the host settings: %w", err)
	}
	return settings, nil
}
