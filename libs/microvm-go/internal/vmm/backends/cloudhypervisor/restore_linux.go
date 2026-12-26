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

//go:build linux

package cloudhypervisor

import (
	"strings"

	"github.com/snapflowio/microvm-go/internal/vmm/backends/cloudhypervisor/vmmapi"
)

const serialSocketSuffix = ".sock"

func prepareRestore(snapshotPath, serialLogPath string) (vmmapi.RestoreConfig, error) {
	config, err := readSnapshotConfig(snapshotPath)
	if err != nil {
		return vmmapi.RestoreConfig{}, err
	}
	return vmmapi.RestoreConfig{
		SourceUrl:         fileURLScheme + snapshotPath,
		MemoryRestoreMode: new(vmmapi.MemoryRestoreModeCopyOnWrite),
		Serial:            restoredSerial(snapshotSerialMode(config), serialLogPath),
	}, nil
}

func restoredSerial(snapshotMode vmmapi.ConsoleMode, serialLogPath string) *vmmapi.SerialConfig {
	serialLogPath = strings.TrimSpace(serialLogPath)
	if serialLogPath == "" {
		return nil
	}
	switch snapshotMode {
	case vmmapi.ConsoleModeFile:
		return &vmmapi.SerialConfig{Mode: vmmapi.ConsoleModeFile, File: new(serialLogPath)}
	case vmmapi.ConsoleModeSocket:
		return &vmmapi.SerialConfig{Mode: vmmapi.ConsoleModeSocket, Socket: new(serialLogPath + serialSocketSuffix)}
	default:
		return nil
	}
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
