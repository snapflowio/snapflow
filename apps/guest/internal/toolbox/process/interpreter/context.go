// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package interpreter

import (
	"context"
	"errors"
	"fmt"

	"github.com/snapflowio/guest/internal/guestenv"
)

var errContextDeleted = errors.New("the context was deleted")

func (c *Context) Info() ContextInfo {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.info
}

func (c *Context) matches(user guestenv.User, cwd string) bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.uid == user.UID && c.info.Cwd == cwd
}

func (c *Context) start(ctx context.Context) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.deleted {
		return errContextDeleted
	}
	if c.info.Active {
		return nil
	}
	user, err := guestenv.DefaultUser()
	if err != nil {
		return err
	}
	started, err := startWorker(ctx, user, c.info.Cwd, c.logger)
	if err != nil {
		return fmt.Errorf("start the Python worker: %w", err)
	}
	c.uid = user.UID
	c.worker = started
	c.info.Active = true
	go started.processQueue()
	go started.monitor(func() { c.deactivate(started) })
	return nil
}

func (c *Context) deactivate(ended *worker) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.worker == ended {
		c.info.Active = false
	}
}

func (c *Context) enqueue(job execJob) {
	c.mu.Lock()
	current := c.worker
	c.mu.Unlock()
	current.enqueue(job)
}

func (c *Context) shutdown() {
	c.mu.Lock()
	c.deleted = true
	current, active := c.worker, c.info.Active
	c.mu.Unlock()
	if active {
		current.stop()
	}
}
