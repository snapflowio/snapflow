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

package main

import (
	"errors"
	"fmt"
	"os"

	"github.com/snapflowio/microvm-go/internal/gpu"
	"github.com/snapflowio/microvm-go/internal/vmm/backends/hcs"
)

var errNotReady = errors.New("this machine cannot run virtual machines yet")

func checkHost() error {
	ready := true
	for _, check := range hcs.Preflight() {
		outcome := "ok"
		if check.Err != nil {
			ready = false
			outcome = "failed: " + check.Err.Error()
		}
		if _, err := fmt.Fprintf(os.Stdout, "%s: %s\n", check.Name, outcome); err != nil {
			return err
		}
	}
	if !ready {
		return errNotReady
	}
	return nil
}

func listGPUs() error {
	adapters, err := gpu.NvidiaAdapters()
	if err != nil {
		return err
	}
	for _, adapter := range adapters {
		if _, err := fmt.Fprintf(
			os.Stdout, "%s %s draws the screen: %t\n  interface: %s\n  driver: %s in %s\n  sharing problem: %v\n",
			adapter.PCIAddress, adapter.PCIDeviceID, adapter.DrawsScreen(), adapter.Interface, adapter.Driver, adapter.DriverFiles,
			adapter.CheckSharing(),
		); err != nil {
			return err
		}
	}
	return nil
}
