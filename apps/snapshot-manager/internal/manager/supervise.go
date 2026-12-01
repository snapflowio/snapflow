// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package manager

import (
	"context"
	"errors"
	"fmt"

	"golang.org/x/sync/errgroup"
)

var errUnexpectedExit = errors.New("component stopped unexpectedly")

func supervise(parent context.Context, components componentSet) error {
	runContext, cancel := context.WithCancel(context.WithoutCancel(parent))
	defer cancel()
	group, groupContext := errgroup.WithContext(runContext)
	for _, registered := range components {
		group.Go(func() error { return runComponent(groupContext, registered) })
	}
	var drainErr error
	select {
	case <-groupContext.Done():
	case <-parent.Done():
		drainErr = drain(context.WithoutCancel(parent), components)
	}
	cancel()
	return errors.Join(drainErr, group.Wait())
}

func runComponent(ctx context.Context, registered registration) error {
	err := registered.component.Run(ctx)
	if ctx.Err() != nil {
		return nil
	}
	if err == nil {
		err = errUnexpectedExit
	}
	return fmt.Errorf("%s: %w", registered.name, err)
}

func drain(ctx context.Context, components componentSet) error {
	var drainErr error
	for _, registered := range components {
		draining, ok := registered.component.(drainer)
		if !ok {
			continue
		}
		if err := draining.Drain(ctx); err != nil {
			drainErr = errors.Join(drainErr, fmt.Errorf("%s: %w", registered.name, err))
		}
	}
	return drainErr
}
