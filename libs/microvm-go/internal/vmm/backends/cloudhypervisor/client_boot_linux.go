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
	"context"

	"github.com/snapflowio/microvm-go/internal/vmm"
	"github.com/snapflowio/microvm-go/internal/vmm/backends/cloudhypervisor/vmmapi"
)

func (c Client) createAndBoot(ctx context.Context, cfg vmm.Config) error {
	api, err := c.api()
	if err != nil {
		return err
	}
	if _, err := api.CreateVMWithResponse(ctx, toVMConfig(cfg)); err != nil {
		return callFailed("create the VM", err)
	}
	_, err = api.BootVMWithResponse(ctx)
	return callFailed("boot the VM", err)
}

func (c Client) restore(ctx context.Context, request vmmapi.RestoreConfig) error {
	api, err := c.api()
	if err != nil {
		return err
	}
	_, err = api.PutVmRestoreWithResponse(ctx, request)
	return callFailed("restore the VM", err)
}
