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

//go:build windows

package engine

import (
	"fmt"
	"log/slog"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/datadir"
	"github.com/snapflowio/microvm-go/internal/vmm"
	"github.com/snapflowio/microvm-go/internal/vmm/backends/hcsvmm"
)

func IsolationFeatures(isolation microvm.Isolation) (microvm.Features, error) {
	if isolation != microvm.IsolationMicroVM {
		return microvm.Features{}, unavailableIsolation(isolation)
	}
	return hcsvmm.Backend{}.Features(), nil
}

func newBackend(assets Assets, _ datadir.Layout, _ *slog.Logger) (vmm.Backend, error) {
	if assets.Isolation != microvm.IsolationMicroVM {
		return nil, unavailableIsolation(assets.Isolation)
	}
	return hcsvmm.NewBackend(), nil
}

func unavailableIsolation(isolation microvm.Isolation) error {
	return fmt.Errorf("the %s isolation is not available on Windows", isolation)
}
