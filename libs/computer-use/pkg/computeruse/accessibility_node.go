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
	"slices"
	"strings"

	"github.com/godbus/dbus/v5"
	"github.com/snapflowio/computer-use/plugin"
)

const (
	propertiesGetMethod = "org.freedesktop.DBus.Properties.Get"
	propertiesSetMethod = "org.freedesktop.DBus.Properties.Set"
	interfaceSeparator  = "."
)

func makeNodeID(sender string, path dbus.ObjectPath) string {
	return sender + ":" + string(path)
}

func parseNodeID(id string) (string, dbus.ObjectPath, error) {
	slash := strings.Index(id, "/")
	if slash <= 1 {
		return "", "", fmt.Errorf("%w: invalid node id %q: missing object path", ErrInvalidRequest, id)
	}
	if id[slash-1] != ':' {
		return "", "", fmt.Errorf("%w: invalid node id %q: missing ':' separator before object path", ErrInvalidRequest, id)
	}
	sender := id[:slash-1]
	path := dbus.ObjectPath(id[slash:])
	if sender == "" {
		return "", "", fmt.Errorf("%w: invalid node id %q: empty bus name", ErrInvalidRequest, id)
	}
	if !path.IsValid() {
		return "", "", fmt.Errorf("%w: invalid node id %q: malformed object path", ErrInvalidRequest, id)
	}
	return sender, path, nil
}

const stateWordBits = 32

func stateBitsToNames(bits []uint32) []string {
	if len(bits) == 0 {
		return nil
	}
	var out []string
	for index, name := range atspiStateNames() {
		if stateBitSet(bits, index) {
			out = append(out, name)
		}
	}
	return out
}

func stateBitSet(bits []uint32, bit int) bool {
	word := bit / stateWordBits
	if word >= len(bits) {
		return false
	}
	return bits[word]&(1<<uint(bit%stateWordBits)) != 0
}

func splitPropertyName(name string) (string, string, error) {
	separator := strings.LastIndex(name, interfaceSeparator)
	if separator < 0 {
		return "", "", fmt.Errorf("%w: property %q has no interface", ErrInvalidRequest, name)
	}
	return name[:separator], name[separator+1:], nil
}

func getProperty(ctx context.Context, obj dbus.BusObject, name string) (dbus.Variant, error) {
	iface, property, err := splitPropertyName(name)
	if err != nil {
		return dbus.Variant{}, err
	}
	var value dbus.Variant
	err = obj.CallWithContext(ctx, propertiesGetMethod, 0, iface, property).Store(&value)
	return value, err
}

func setProperty(ctx context.Context, obj dbus.BusObject, name string, value any) error {
	iface, property, err := splitPropertyName(name)
	if err != nil {
		return err
	}
	return obj.CallWithContext(ctx, propertiesSetMethod, 0, iface, property, dbus.MakeVariant(value)).Store()
}

func getStringProp(ctx context.Context, obj dbus.BusObject, prop string) string {
	v, err := getProperty(ctx, obj, prop)
	if err != nil {
		return ""
	}
	if s, ok := v.Value().(string); ok {
		return s
	}
	return ""
}

func getChildren(ctx context.Context, conn *dbus.Conn, sender string, path dbus.ObjectPath) ([]accessibleRef, error) {
	obj := conn.Object(sender, path)
	var refs []accessibleRef
	if err := obj.CallWithContext(ctx, ifaceAccessible+".GetChildren", 0).Store(&refs); err != nil {
		return nil, classifyDbusError(err)
	}
	return refs, nil
}

func getState(ctx context.Context, obj dbus.BusObject) ([]uint32, error) {
	var bits []uint32
	if err := obj.CallWithContext(ctx, ifaceAccessible+".GetState", 0).Store(&bits); err != nil {
		return nil, classifyDbusError(err)
	}
	return bits, nil
}

func getInterfaces(ctx context.Context, obj dbus.BusObject) ([]string, error) {
	var ifaces []string
	err := obj.CallWithContext(ctx, ifaceAccessible+".GetInterfaces", 0).Store(&ifaces)
	return ifaces, classifyDbusError(err)
}

func requireInterface(ctx context.Context, obj dbus.BusObject, iface string) error {
	ifaces, err := getInterfaces(ctx, obj)
	if err != nil {
		return err
	}
	if !slices.Contains(ifaces, iface) {
		return ErrActionNotSupported
	}
	return nil
}

func getExtents(ctx context.Context, obj dbus.BusObject) (plugin.AccessibilityBounds, bool) {
	var ext struct {
		X, Y, W, H int32
	}
	if err := obj.CallWithContext(ctx, ifaceComponent+".GetExtents", 0, coordTypeScreen).Store(&ext); err != nil {
		return plugin.AccessibilityBounds{}, false
	}
	return plugin.AccessibilityBounds{X: int(ext.X), Y: int(ext.Y), Width: int(ext.W), Height: int(ext.H)}, true
}

func getActionNames(ctx context.Context, obj dbus.BusObject) ([]string, error) {
	v, err := getProperty(ctx, obj, ifaceAction+".NActions")
	if err != nil {
		return nil, classifyDbusError(err)
	}
	count, ok := v.Value().(int32)
	if !ok || count <= 0 {
		return nil, nil
	}
	out := make([]string, 0, count)
	for i := int32(0); i < count; i++ {
		var name string
		if err := obj.CallWithContext(ctx, ifaceAction+".GetName", 0, i).Store(&name); err != nil {
			return nil, classifyDbusError(err)
		}
		out = append(out, name)
	}
	return out, nil
}

func fetchNodeMeta(ctx context.Context, conn *dbus.Conn, sender string, path dbus.ObjectPath) (*plugin.AccessibilityNode, error) {
	obj := conn.Object(sender, path)

	var role string
	if err := obj.CallWithContext(ctx, ifaceAccessible+".GetRoleName", 0).Store(&role); err != nil {
		return nil, classifyDbusError(err)
	}

	node := &plugin.AccessibilityNode{
		ID:          makeNodeID(sender, path),
		Role:        role,
		Name:        getStringProp(ctx, obj, ifaceAccessible+".Name"),
		Description: getStringProp(ctx, obj, ifaceAccessible+".Description"),
	}

	if bits, err := getState(ctx, obj); err == nil {
		node.States = stateBitsToNames(bits)
	}

	ifaces, err := getInterfaces(ctx, obj)
	if err != nil {
		return node, nil
	}
	if slices.Contains(ifaces, ifaceComponent) {
		if b, ok := getExtents(ctx, obj); ok {
			node.Bounds = b
		}
	}

	if slices.Contains(ifaces, ifaceAction) {
		if actions, err := getActionNames(ctx, obj); err == nil {
			node.Actions = actions
		}
	}

	return node, nil
}
