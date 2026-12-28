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
	"fmt"
	"regexp"
	"slices"
	"strings"

	"github.com/godbus/dbus/v5"
	"github.com/snapflowio/computer-use/plugin"
)

const (
	findDefaultLimit = 500
	findCeilingLimit = 5000
)

func (c *ComputerUse) findAccessibilityNodes(ctx context.Context, scope A11yScope, filter *plugin.FindAccessibilityNodesRequest) ([]plugin.AccessibilityNode, bool, error) {
	limit := filter.Limit
	if limit <= 0 {
		limit = findDefaultLimit
	}
	if limit > findCeilingLimit {
		limit = findCeilingLimit
	}

	matcher, err := buildFilterMatcher(filter)
	if err != nil {
		return nil, false, err
	}

	conn, err := c.connectA11yContext(ctx)
	if err != nil {
		return nil, false, err
	}
	root, err := c.resolveScopeRoot(ctx, conn, scope, filter.PID)
	if err != nil {
		return nil, false, err
	}

	search := &nodeSearch{ctx: ctx, conn: conn, match: matcher, limit: limit, budget: walkBudget, matches: []plugin.AccessibilityNode{}}
	truncated, err := search.walk(root.Sender, root.Path, false)
	if err != nil {
		return nil, false, err
	}
	return search.matches, truncated, nil
}

type nodeSearch struct {
	ctx     context.Context
	conn    *dbus.Conn
	match   nodePredicate
	limit   int
	budget  int
	matches []plugin.AccessibilityNode
}

func (s *nodeSearch) walk(sender string, path dbus.ObjectPath, ignoreMissing bool) (bool, error) {
	if s.budget <= 0 || s.ctx.Err() != nil {
		return true, nil
	}
	s.budget--
	node, err := fetchNodeMeta(s.ctx, s.conn, sender, path)
	if err != nil && s.ctx.Err() != nil {
		return true, nil
	}
	if err != nil {
		return false, missingNodeError(err, ignoreMissing)
	}
	if s.match(node) && s.record(node) {
		return true, nil
	}
	refs, err := getChildren(s.ctx, s.conn, sender, path)
	if err != nil && s.ctx.Err() != nil {
		return true, nil
	}
	if err != nil {
		return false, missingNodeError(err, ignoreMissing)
	}
	return s.walkChildren(refs)
}

func (s *nodeSearch) record(node *plugin.AccessibilityNode) bool {
	s.matches = append(s.matches, *node)
	return len(s.matches) >= s.limit
}

func (s *nodeSearch) walkChildren(refs []accessibleRef) (bool, error) {
	for _, ref := range refs {
		if s.budget <= 0 {
			return true, nil
		}
		truncated, err := s.walk(ref.Sender, ref.Path, true)
		if err != nil || truncated {
			return truncated, err
		}
	}
	return s.budget <= 0, nil
}

func missingNodeError(err error, ignoreMissing bool) error {
	if ignoreMissing && isDisappearingNodeError(err) {
		return nil
	}
	return err
}

const (
	nameMatchExact     = "exact"
	nameMatchSubstring = "substring"
	nameMatchRegex     = "regex"
)

type nodePredicate func(*plugin.AccessibilityNode) bool

func buildFilterMatcher(filter *plugin.FindAccessibilityNodesRequest) (nodePredicate, error) {
	nameMatches, err := nameMatcher(filter.Name, filter.NameMatch)
	if err != nil {
		return nil, err
	}
	var predicates []nodePredicate
	if role := strings.ToLower(filter.Role); role != "" {
		predicates = append(predicates, func(node *plugin.AccessibilityNode) bool { return strings.ToLower(node.Role) == role })
	}
	if filter.Name != "" {
		predicates = append(predicates, nameMatches)
	}
	for _, want := range filter.States {
		predicates = append(predicates, func(node *plugin.AccessibilityNode) bool { return slices.Contains(node.States, want) })
	}
	return func(node *plugin.AccessibilityNode) bool {
		for _, predicate := range predicates {
			if !predicate(node) {
				return false
			}
		}
		return true
	}, nil
}

func nameMatcher(name, mode string) (nodePredicate, error) {
	switch mode {
	case nameMatchExact:
		return func(node *plugin.AccessibilityNode) bool { return node.Name == name }, nil
	case "", nameMatchSubstring:
		return func(node *plugin.AccessibilityNode) bool { return strings.Contains(node.Name, name) }, nil
	case nameMatchRegex:
		pattern, err := regexp.Compile(name)
		if err != nil {
			return nil, fmt.Errorf("%w: invalid regex for name filter: %w", ErrInvalidRequest, err)
		}
		return func(node *plugin.AccessibilityNode) bool { return pattern.MatchString(node.Name) }, nil
	default:
		return nil, fmt.Errorf("%w: unknown nameMatch mode %q, want exact|substring|regex", ErrInvalidRequest, mode)
	}
}
