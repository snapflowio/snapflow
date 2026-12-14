// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

package cloudhypervisor

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"

	"github.com/snapflowio/microvm-go/internal/cloudhypervisor/vmmapi"
	"github.com/snapflowio/microvm-go/internal/fileio"
)

const (
	snapshotConfigFileMode = 0o644
	snapshotNetworksKey    = "net"
	snapshotHostMACKey     = "host_mac"
	snapshotMemoryKey      = "memory"
	snapshotHugePagesKey   = "thp"
	snapshotSerialKey      = "serial"
	snapshotModeKey        = "mode"
)

func FinalizeStagedSnapshot(snapshotPath, vmmDataDir, machineDataDir string) error {
	config, err := readSnapshotConfig(snapshotPath)
	if err != nil {
		return err
	}
	if vmmDataDir != machineDataDir {
		config = rewriteForkConfig(config, vmmDataDir, machineDataDir)
	}
	forgetHostMACs(config)
	if err := disableCopyOnWriteHugePages(config); err != nil {
		return err
	}
	data, err := encodeSnapshotConfig(config)
	if err != nil {
		return err
	}
	if err := os.WriteFile(filepath.Join(snapshotPath, SnapshotConfigFile), data, snapshotConfigFileMode); err != nil {
		return fmt.Errorf("write Cloud Hypervisor snapshot configuration: %w", err)
	}
	return nil
}

func readSnapshotConfig(snapshotPath string) (map[string]any, error) {
	data, err := os.ReadFile(filepath.Join(snapshotPath, SnapshotConfigFile))
	if err != nil {
		return nil, fmt.Errorf("read Cloud Hypervisor snapshot configuration: %w", err)
	}
	var config map[string]any
	if err := json.Unmarshal(data, &config); err != nil {
		return nil, fmt.Errorf("decode Cloud Hypervisor snapshot configuration: %w", err)
	}
	return config, nil
}

func encodeSnapshotConfig(config map[string]any) ([]byte, error) {
	data, err := json.MarshalIndent(config, "", "  ")
	if err != nil {
		return nil, fmt.Errorf("encode Cloud Hypervisor snapshot configuration: %w", err)
	}
	return data, nil
}

func editSnapshotConfig(snapshotPath string, edit func(map[string]any) map[string]any) error {
	config, err := readSnapshotConfig(snapshotPath)
	if err != nil {
		return err
	}
	data, err := encodeSnapshotConfig(edit(config))
	if err != nil {
		return err
	}
	configPath := filepath.Join(snapshotPath, SnapshotConfigFile)
	if err := fileio.WriteAtomic(configPath, data, snapshotConfigFileMode); err != nil {
		return fmt.Errorf("write Cloud Hypervisor snapshot configuration: %w", err)
	}
	if err := fileio.SyncPaths(configPath); err != nil {
		return fmt.Errorf("commit Cloud Hypervisor snapshot configuration: %w", err)
	}
	return nil
}

func forgetHostMACs(config map[string]any) {
	networks, ok := config[snapshotNetworksKey].([]any)
	if !ok {
		return
	}
	for _, entry := range networks {
		if network, ok := entry.(map[string]any); ok {
			delete(network, snapshotHostMACKey)
		}
	}
}

func disableCopyOnWriteHugePages(config map[string]any) error {
	memory, ok := config[snapshotMemoryKey].(map[string]any)
	if !ok {
		return fmt.Errorf("the Cloud Hypervisor snapshot configuration has no %q section", snapshotMemoryKey)
	}
	memory[snapshotHugePagesKey] = false
	return nil
}

func snapshotSerialMode(config map[string]any) vmmapi.ConsoleMode {
	serial, ok := config[snapshotSerialKey].(map[string]any)
	if !ok {
		return ""
	}
	mode, ok := serial[snapshotModeKey].(string)
	if !ok {
		return ""
	}
	return vmmapi.ConsoleMode(mode)
}
