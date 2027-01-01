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

package engine

import (
	"fmt"
	"log/slog"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/datadir"
	"github.com/snapflowio/microvm-go/internal/vmm"
	"github.com/snapflowio/microvm-go/internal/vmm/backends/cloudhypervisor"
	"github.com/snapflowio/microvm-go/internal/vmm/backends/gvisor"
)

func IsolationFeatures(isolation microvm.Isolation) (microvm.Features, error) {
	switch isolation {
	case microvm.IsolationMicroVM:
		return cloudhypervisor.Backend{}.Features(), nil
	case microvm.IsolationGVisor:
		return gvisor.Backend{}.Features(), nil
	default:
		return microvm.Features{}, unknownIsolation(isolation)
	}
}

func newBackend(assets Assets, paths datadir.Layout, logger *slog.Logger) (vmm.Backend, error) {
	switch assets.Isolation {
	case microvm.IsolationMicroVM:
		binary, err := cloudhypervisor.BinaryInfo{
			Path:    assets.Hypervisor,
			Version: assets.HypervisorVersion,
		}.Normalized()
		if err != nil {
			return nil, err
		}
		return cloudhypervisor.NewBackend(binary), nil
	case microvm.IsolationGVisor:
		return gvisor.NewBackend(gvisor.Config{
			Runtime: assets.Hypervisor, Version: assets.HypervisorVersion,
			RootDirectory: paths.SystemSandboxRoots(), Logger: logger,
		})
	default:
		return nil, unknownIsolation(assets.Isolation)
	}
}

func unknownIsolation(isolation microvm.Isolation) error {
	return fmt.Errorf("no engine on this machine provides the isolation %q", isolation)
}
