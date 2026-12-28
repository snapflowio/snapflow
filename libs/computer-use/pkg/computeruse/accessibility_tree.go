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

package computeruse

import (
	"context"
	"errors"
	"fmt"

	"github.com/godbus/dbus/v5"
	"github.com/snapflowio/computer-use/plugin"
)

func (c *ComputerUse) resolveScopeRoot(ctx context.Context, conn *dbus.Conn, scope A11yScope, pid int) (accessibleRef, error) {
	switch scope {
	case A11yScopeAll, "":
		return accessibleRef{Sender: atspiRegistryBus, Path: atspiRootPath}, nil
	case A11yScopeFocused:
		return c.getFocusedAppRoot(ctx, conn)
	case A11yScopePID:
		return c.getAppRootByPID(ctx, conn, pid)
	default:
		return accessibleRef{}, fmt.Errorf("%w: unknown scope %q", ErrInvalidScope, scope)
	}
}

func (c *ComputerUse) getFocusedAppRoot(ctx context.Context, conn *dbus.Conn) (accessibleRef, error) {
	apps, err := getChildren(ctx, conn, atspiRegistryBus, atspiRootPath)
	if err != nil {
		return accessibleRef{}, err
	}
	for _, app := range apps {
		if appHasActiveWindow(ctx, conn, app) {
			return app, nil
		}
	}
	return accessibleRef{Sender: atspiRegistryBus, Path: atspiRootPath}, nil
}

func appHasActiveWindow(ctx context.Context, conn *dbus.Conn, app accessibleRef) bool {
	windows, err := getChildren(ctx, conn, app.Sender, app.Path)
	if err != nil {
		return false
	}
	for _, w := range windows {
		window := conn.Object(w.Sender, w.Path)
		bits, err := getState(ctx, window)
		if err != nil || !stateBitSet(bits, stateActive) {
			continue
		}
		if bounds, known := getExtents(ctx, window); !known || onScreen(bounds) {
			return true
		}
	}
	return false
}

func onScreen(bounds plugin.AccessibilityBounds) bool {
	return bounds.X+bounds.Width > 0 && bounds.Y+bounds.Height > 0
}

func getConnectionUnixProcessID(ctx context.Context, bus dbus.BusObject, sender string) (int, error) {
	var pid uint32
	if err := bus.CallWithContext(ctx, "org.freedesktop.DBus.GetConnectionUnixProcessID", 0, sender).Store(&pid); err != nil {
		return 0, classifyDbusError(err)
	}
	return int(pid), nil
}

func (c *ComputerUse) getAppRootByPID(ctx context.Context, conn *dbus.Conn, pid int) (accessibleRef, error) {
	if pid <= 0 {
		return accessibleRef{}, fmt.Errorf("%w: pid must be positive", ErrInvalidRequest)
	}
	apps, err := getChildren(ctx, conn, atspiRegistryBus, atspiRootPath)
	if err != nil {
		return accessibleRef{}, err
	}
	bus := conn.BusObject()
	for _, app := range apps {
		appPID, err := getConnectionUnixProcessID(ctx, bus, app.Sender)
		if err != nil {
			if errors.Is(err, ErrNodeNotFound) {
				continue
			}
			return accessibleRef{}, err
		}
		if appPID == pid {
			return app, nil
		}
	}
	return accessibleRef{}, fmt.Errorf("%w: pid %d", ErrNoAccessibleRoot, pid)
}

func (c *ComputerUse) getAccessibilityTree(ctx context.Context, scope A11yScope, pid, maxDepth int) (*plugin.AccessibilityNode, bool, error) {
	conn, err := c.connectA11yContext(ctx)
	if err != nil {
		return nil, false, err
	}
	root, err := c.resolveScopeRoot(ctx, conn, scope, pid)
	if err != nil {
		return nil, false, err
	}
	walk := &treeWalk{ctx: ctx, conn: conn, budget: walkBudget}
	node, err := walk.node(root.Sender, root.Path, maxDepth)
	if err != nil {
		return nil, false, err
	}
	if node == nil {
		return nil, false, fmt.Errorf("read the accessibility root: %w", context.Cause(ctx))
	}
	return node, walk.budget <= 0, nil
}

type treeWalk struct {
	ctx    context.Context
	conn   *dbus.Conn
	budget int
}

func (w *treeWalk) expired() bool {
	if w.ctx.Err() == nil {
		return false
	}
	w.budget = 0
	return true
}

func (w *treeWalk) node(sender string, path dbus.ObjectPath, maxDepth int) (*plugin.AccessibilityNode, error) {
	if w.budget <= 0 || w.expired() {
		return nil, nil
	}
	w.budget--
	node, err := fetchNodeMeta(w.ctx, w.conn, sender, path)
	if err != nil && w.expired() {
		return nil, nil
	}
	if err != nil || maxDepth == 0 {
		return node, err
	}
	refs, err := getChildren(w.ctx, w.conn, sender, path)
	if err != nil && w.expired() {
		return node, nil
	}
	if err != nil {
		return node, missingNodeError(err, true)
	}
	node.Children, err = w.children(refs, childDepth(maxDepth))
	return node, err
}

func childDepth(maxDepth int) int {
	if maxDepth > 0 {
		return maxDepth - 1
	}
	return maxDepth
}

func (w *treeWalk) children(refs []accessibleRef, depth int) ([]*plugin.AccessibilityNode, error) {
	var children []*plugin.AccessibilityNode
	for _, ref := range refs {
		if w.budget <= 0 {
			break
		}
		child, err := w.node(ref.Sender, ref.Path, depth)
		if err != nil {
			if isDisappearingNodeError(err) {
				continue
			}
			return nil, err
		}
		if child != nil {
			children = append(children, child)
		}
	}
	return children, nil
}
