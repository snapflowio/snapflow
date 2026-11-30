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
	"strings"

	"github.com/snapflowio/computer-use/plugin"
)

type A11yScope string

const (
	A11yScopeFocused A11yScope = "focused"
	A11yScopePID     A11yScope = "pid"
	A11yScopeAll     A11yScope = "all"
)

var (
	ErrA11yUnavailable    = errors.New(plugin.A11yUnavailableMessage)
	ErrNoAccessibleRoot   = errors.New(plugin.A11yNoAccessibleRootMessage)
	ErrNodeNotFound       = errors.New(plugin.A11yNodeNotFoundMessage)
	ErrActionNotSupported = errors.New(plugin.A11yActionNotSupportedMessage)
	ErrInvalidScope       = errors.New(plugin.A11yInvalidScopeMessage)
	ErrInvalidRequest     = errors.New(plugin.A11yInvalidRequestMessage)
)

func parseWireScope(s string) (A11yScope, error) {
	switch scope := A11yScope(strings.ToLower(strings.TrimSpace(s))); scope {
	case "", A11yScopeFocused:
		return A11yScopeFocused, nil
	case A11yScopePID, A11yScopeAll:
		return scope, nil
	default:
		return "", fmt.Errorf("%w: got %q, expected focused|pid|all", ErrInvalidScope, s)
	}
}

func (c *ComputerUse) GetAccessibilityTree(req *plugin.GetAccessibilityTreeRequest) (*plugin.AccessibilityTreeResponse, error) {
	scope, err := parseWireScope(req.Scope)
	if err != nil {
		return nil, err
	}
	ctx, cancel := a11yRequestContext()
	defer cancel()
	node, truncated, err := c.getAccessibilityTree(ctx, scope, req.PID, req.MaxDepth)
	if err != nil {
		return nil, err
	}
	return &plugin.AccessibilityTreeResponse{Root: *node, Truncated: truncated}, nil
}

func (c *ComputerUse) FindAccessibilityNodes(req *plugin.FindAccessibilityNodesRequest) (*plugin.AccessibilityNodesResponse, error) {
	scope, err := parseWireScope(req.Scope)
	if err != nil {
		return nil, err
	}
	ctx, cancel := a11yRequestContext()
	defer cancel()
	matches, truncated, err := c.findAccessibilityNodes(ctx, scope, req)
	if err != nil {
		return nil, err
	}
	return &plugin.AccessibilityNodesResponse{Matches: matches, Truncated: truncated}, nil
}

func (c *ComputerUse) FocusAccessibilityNode(req *plugin.AccessibilityNodeRequest) error {
	ctx, cancel := a11yRequestContext()
	defer cancel()
	return c.focusAccessibilityNode(ctx, req.ID)
}

func (c *ComputerUse) InvokeAccessibilityNode(req *plugin.AccessibilityInvokeRequest) error {
	ctx, cancel := a11yRequestContext()
	defer cancel()
	return c.invokeAccessibilityNode(ctx, req.ID, req.Action)
}

func (c *ComputerUse) SetAccessibilityNodeValue(req *plugin.AccessibilitySetValueRequest) error {
	ctx, cancel := a11yRequestContext()
	defer cancel()
	return c.setAccessibilityNodeValue(ctx, req.ID, req.Value)
}

func a11yRequestContext() (context.Context, context.CancelFunc) {
	return context.WithTimeout(context.Background(), a11yCallTimeout)
}
