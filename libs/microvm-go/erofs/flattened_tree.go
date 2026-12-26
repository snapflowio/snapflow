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

package erofs

import (
	"fmt"
	"maps"
	"slices"
	"strings"
)

const (
	rootPath                  = ""
	treeNodeOverheadBytes     = 104
	treeChildSlotBytes        = 56
	treeChildMapOverheadBytes = 288
	maximumTreeBytes          = 512 << 20
	maximumSymlinkHops        = 40
	currentDirectory          = "."
	parentDirectory           = ".."
)

type flattenedNode struct {
	parent    *flattenedNode
	name      string
	children  map[string]*flattenedNode
	slots     int
	directory bool
	link      string
	created   int
	touched   int
}

type flattenedTree struct {
	root  *flattenedNode
	bytes int64
}

func newFlattenedTree() *flattenedTree {
	return &flattenedTree{root: &flattenedNode{directory: true}}
}

func (t *flattenedTree) find(name string) *flattenedNode {
	node := t.root
	if name == rootPath {
		return node
	}
	for part := range strings.SplitSeq(name, pathSeparator) {
		if node = node.children[part]; node == nil {
			return nil
		}
	}
	return node
}

func (n *flattenedNode) child(name string) *flattenedNode {
	if n == nil {
		return nil
	}
	return n.children[name]
}

func (t *flattenedTree) resolveParent(name string) (string, error) {
	if name == rootPath {
		return rootPath, nil
	}
	parts := strings.Split(name, pathSeparator)
	base := parts[len(parts)-1]
	pending := parts[:len(parts)-1]
	resolved := make([]string, 0, len(parts))
	nodes := []*flattenedNode{t.root}
	for hops := 0; len(pending) > 0; {
		part := pending[0]
		pending = pending[1:]
		switch part {
		case "", currentDirectory:
			continue
		case parentDirectory:
			if len(resolved) > 0 {
				resolved, nodes = resolved[:len(resolved)-1], nodes[:len(nodes)-1]
			}
			continue
		}
		node := nodes[len(nodes)-1].child(part)
		if node == nil || node.link == "" {
			resolved, nodes = append(resolved, part), append(nodes, node)
			continue
		}
		if hops++; hops > maximumSymlinkHops {
			return "", fmt.Errorf("its path leads through more than %d symbolic links", maximumSymlinkHops)
		}
		if strings.HasPrefix(node.link, pathSeparator) {
			resolved, nodes = resolved[:0], nodes[:1]
		}
		pending = slices.Concat(strings.Split(node.link, pathSeparator), pending)
	}
	path := strings.Join(append(resolved, base), pathSeparator)
	return path, validEntryPath(path)
}

func (t *flattenedTree) add(name string, directory bool, link string, layer int) error {
	node := t.root
	if name != rootPath {
		for part := range strings.SplitSeq(name, pathSeparator) {
			child, exists := node.children[part]
			if !exists {
				var err error
				if child, err = t.attach(node, part, layer); err != nil {
					return err
				}
			}
			node = child
		}
	}
	growth := int64(len(link) - len(node.link))
	if err := t.reserve(growth); err != nil {
		return err
	}
	node.directory, node.link = directory, strings.Clone(link)
	node.created = layer
	for current := node; current != nil && current.touched != layer; current = current.parent {
		current.touched = layer
	}
	return nil
}

func (t *flattenedTree) attach(parent *flattenedNode, name string, layer int) (*flattenedNode, error) {
	cost := nodeBytes(name)
	grows := len(parent.children) == parent.slots
	if grows {
		cost += treeChildSlotBytes
	}
	if parent.children == nil {
		cost += treeChildMapOverheadBytes
	}
	if err := t.reserve(cost); err != nil {
		return nil, err
	}
	child := &flattenedNode{parent: parent, name: strings.Clone(name), directory: true, created: layer}
	if parent.children == nil {
		parent.children = make(map[string]*flattenedNode)
	}
	if grows {
		parent.slots++
	}
	parent.children[child.name] = child
	return child, nil
}

func (t *flattenedTree) reserve(cost int64) error {
	if t.bytes+cost > maximumTreeBytes {
		return fmt.Errorf("%w: merging its layers needs more than %d bytes of memory", ErrImageTooManyEntries, maximumTreeBytes)
	}
	t.bytes += cost
	return nil
}

func (t *flattenedTree) remove(name string) {
	node := t.find(name)
	if node == nil || node.parent == nil {
		return
	}
	delete(node.parent.children, node.name)
	t.bytes -= node.subtreeBytes()
}

func (n *flattenedNode) subtreeBytes() int64 {
	total := nodeBytes(n.name) + int64(len(n.link)) + int64(n.slots)*treeChildSlotBytes
	if n.children != nil {
		total += treeChildMapOverheadBytes
	}
	for _, child := range n.children {
		total += child.subtreeBytes()
	}
	return total
}

func (n *flattenedNode) sortedChildren() []*flattenedNode {
	children := make([]*flattenedNode, 0, len(n.children))
	for _, name := range slices.Sorted(maps.Keys(n.children)) {
		children = append(children, n.children[name])
	}
	return children
}

func nodeBytes(name string) int64 {
	return int64(len(name)) + treeNodeOverheadBytes
}
