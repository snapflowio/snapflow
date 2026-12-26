// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package daemon

import (
	"context"
	"errors"
	"fmt"

	"golang.org/x/sync/errgroup"
)

var errUnexpectedExit = errors.New("component exited while its stage was running")

type stage struct {
	ctx    context.Context
	cancel context.CancelFunc
	group  *errgroup.Group
}

func startStage(parent context.Context, components componentSet) *stage {
	ctx, cancel := context.WithCancel(parent)
	group, groupContext := errgroup.WithContext(ctx)
	for _, registered := range components {
		group.Go(func() error { return runComponent(groupContext, registered) })
	}
	return &stage{ctx: groupContext, cancel: cancel, group: group}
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

func (group *stage) Done() <-chan struct{} { return group.ctx.Done() }

func (group *stage) stop() error {
	group.cancel()
	return group.group.Wait()
}
