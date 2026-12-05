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

package engine

import (
	"context"
	"fmt"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/images"
	"golang.org/x/sync/errgroup"
)

func (e *Engine) prepare(ctx context.Context, guestConfig GuestConfig) (microvm.Prepared, error) {
	var prepared microvm.Prepared
	var bundles []microvm.PreparedBundle
	group, groupContext := errgroup.WithContext(ctx)
	group.Go(func() error {
		return e.launcher.VerifyBinary(groupContext)
	})
	group.Go(func() error {
		if _, err := images.ResolvePlatform(guestConfig.Platform); err != nil {
			return err
		}
		var err error
		prepared, err = e.launcher.PrepareBootAssets(groupContext)
		return err
	})
	group.Go(func() error {
		var err error
		bundles, err = e.images.PrepareBundles(groupContext, guestConfig.Platform, guestConfig.Capabilities)
		return err
	})
	if err := group.Wait(); err != nil {
		return microvm.Prepared{}, fmt.Errorf("prepare hypervisor and guest assets: %w", err)
	}
	prepared.Bundles = bundles
	return prepared, nil
}
