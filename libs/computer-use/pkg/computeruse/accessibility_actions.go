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
	"strconv"
	"strings"
)

func (c *ComputerUse) focusAccessibilityNode(ctx context.Context, id string) error {
	sender, path, err := parseNodeID(id)
	if err != nil {
		return err
	}
	conn, err := c.connectA11yContext(ctx)
	if err != nil {
		return err
	}
	obj := conn.Object(sender, path)

	var ok bool
	if err := obj.CallWithContext(ctx, ifaceComponent+".GrabFocus", 0).Store(&ok); err != nil {
		return classifyDbusError(err)
	}
	if !ok {
		return ErrActionNotSupported
	}
	return nil
}

func (c *ComputerUse) invokeAccessibilityNode(ctx context.Context, id, action string) error {
	sender, path, err := parseNodeID(id)
	if err != nil {
		return err
	}
	conn, err := c.connectA11yContext(ctx)
	if err != nil {
		return err
	}
	obj := conn.Object(sender, path)
	if err := requireInterface(ctx, obj, ifaceAction); err != nil {
		return err
	}

	actions, err := getActionNames(ctx, obj)
	if err != nil {
		return err
	}

	idx := actionIndex(actions, action)
	if idx < 0 {
		return ErrActionNotSupported
	}

	var ok bool
	if err := obj.CallWithContext(ctx, ifaceAction+".DoAction", 0, int32(idx)).Store(&ok); err != nil {
		return classifyDbusError(err)
	}
	if !ok {
		return fmt.Errorf("%w: DoAction(%d) returned false", ErrActionNotSupported, idx)
	}
	return nil
}

func actionIndex(actions []string, action string) int {
	if len(actions) == 0 {
		return -1
	}
	if action == "" {
		return 0
	}
	for i, name := range actions {
		if strings.EqualFold(name, action) {
			return i
		}
	}
	return -1
}

func isDisappearingNodeError(err error) bool {
	return errors.Is(err, ErrNodeNotFound)
}

func (c *ComputerUse) setAccessibilityNodeValue(ctx context.Context, id, value string) error {
	sender, path, err := parseNodeID(id)
	if err != nil {
		return err
	}
	conn, err := c.connectA11yContext(ctx)
	if err != nil {
		return err
	}
	obj := conn.Object(sender, path)

	var ok bool
	etErr := obj.CallWithContext(ctx, ifaceEditableText+".SetTextContents", 0, value).Store(&ok)
	if etErr == nil {
		if !ok {
			return fmt.Errorf("%w: the node refused the text", ErrActionNotSupported)
		}
		return nil
	}
	if translated := classifyDbusError(etErr); !errors.Is(translated, ErrActionNotSupported) {
		return translated
	}

	f, parseErr := strconv.ParseFloat(value, 64)
	if parseErr != nil {
		return fmt.Errorf("%w: this node takes no text; only a number can be set on it", ErrActionNotSupported)
	}
	if err := requireInterface(ctx, obj, ifaceValue); err != nil {
		return err
	}
	if err := setProperty(ctx, obj, ifaceValue+".CurrentValue", f); err != nil {
		return classifyDbusError(err)
	}
	return nil
}
