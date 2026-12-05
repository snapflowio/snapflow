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
	"context"
	"fmt"
)

const (
	SnapshotMemoryFile = "memory-ranges"
	SnapshotConfigFile = "config.json"
	SnapshotStateFile  = "state.json"
	APISocketName      = "ch.sock"
	SerialConsole      = "ttyS0"
	apiSocketFlag      = "--api-socket"
	seccompFlag        = "--seccomp"
	seccompEnforce     = "true"
	eventMonitorFlag   = "--event-monitor"
	eventMonitorPath   = "path="
	vmmName            = "cloud-hypervisor"
)

func Start(ctx context.Context, cfg Config) (Process, error) {
	return launch(ctx, cfg, launchSpec{Name: vmmName, Arguments: vmmArguments(cfg), Sysfs: true, Initialize: func() error {
		return NewClient(cfg.SocketPath).createAndBoot(ctx, cfg)
	}})
}

func Restore(ctx context.Context, cfg Config, snapshotPath string, options RestoreOptions) (Process, error) {
	request, err := prepareRestore(snapshotPath, options)
	if err != nil {
		return Process{}, fmt.Errorf("prepare Cloud Hypervisor restore: %w", err)
	}
	return launch(ctx, cfg, launchSpec{Name: vmmName, Arguments: vmmArguments(cfg), ReadOnly: []string{snapshotPath}, Sysfs: true, Initialize: func() error {
		return NewClient(cfg.SocketPath).restore(ctx, request)
	}})
}

func vmmArguments(cfg Config) []string {
	arguments := []string{apiSocketFlag, apiSocketArgument(), seccompFlag, seccompEnforce}
	if cfg.EventLogPath != "" {
		arguments = append(arguments, eventMonitorFlag, eventMonitorPath+cfg.EventLogPath)
	}
	return arguments
}
