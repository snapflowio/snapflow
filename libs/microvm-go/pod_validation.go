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

package microvm

import (
	"errors"
	"fmt"
	"net/netip"
	"path"
	"regexp"
	"slices"
	"strings"

	"github.com/snapflowio/microvm-go/guest"
)

var networkNamePattern = regexp.MustCompile(`^[a-zA-Z0-9_](?:[a-zA-Z0-9_.-]*[a-zA-Z0-9_])?$`)

type podPortKey struct {
	container string
	port      int
	protocol  PortProtocol
}

func (p PodSpec) Validate() error {
	members := make([]guest.PodMember, 0, len(p.Containers))
	for _, container := range p.Containers {
		members = append(members, guest.PodMember{Name: container.Name, DependsOn: container.DependencyNames()})
	}
	if err := guest.ValidatePodMembers(members); err != nil {
		return err
	}
	networkModes := make(map[string]string, len(p.Containers))
	for _, container := range p.Containers {
		networkModes[container.Name] = container.NetworkMode
	}
	for _, container := range p.Containers {
		if err := container.validate(networkModes); err != nil {
			return fmt.Errorf("validate container %q: %w", container.Name, err)
		}
		if p.FilesImage == "" && slices.ContainsFunc(container.Mounts, func(mount ContainerMount) bool { return mount.ImageFiles != nil }) {
			return fmt.Errorf("the mounts of container %q need the files image of the pod", container.Name)
		}
	}
	if err := p.validatePorts(networkModes); err != nil {
		return err
	}
	if err := p.validateHosts(); err != nil {
		return err
	}
	return p.validateSearchDomains()
}

func (c ContainerSpec) validate(networkModes map[string]string) error {
	if strings.TrimSpace(c.Image) == "" {
		return errors.New("an image is required")
	}
	for _, dependency := range c.DependsOn {
		if !dependency.Condition.Valid() {
			return fmt.Errorf("unsupported dependency condition %q", dependency.Condition)
		}
	}
	for _, mount := range c.Mounts {
		if err := mount.validate(); err != nil {
			return err
		}
	}
	if err := c.validateNetwork(networkModes); err != nil {
		return err
	}
	if err := c.validateLimits(); err != nil {
		return err
	}
	if err := c.Workload.Validate(); err != nil {
		return fmt.Errorf("validate workload lifecycle: %w", err)
	}
	if c.Workload != nil && c.Workload.StopSignal != "" && !slices.Contains(guest.WorkloadStopSignals(), c.Workload.StopSignal) {
		return fmt.Errorf("unsupported workload stop signal %q", c.Workload.StopSignal)
	}
	return nil
}

func (c ContainerSpec) validateNetwork(networkModes map[string]string) error {
	if c.NetworkMode == ContainerNetworkPod {
		return c.validateNetworkNames()
	}
	if len(c.NetworkAliases) > 0 {
		return fmt.Errorf("network aliases need the pod network, the network mode is %q", c.NetworkMode)
	}
	if c.NetworkMode == ContainerNetworkNone {
		return nil
	}
	peer, joins := JoinedContainer(c.NetworkMode)
	if !joins {
		return fmt.Errorf("unsupported network mode %q", c.NetworkMode)
	}
	peerMode, exists := networkModes[peer]
	if !exists || peer == c.Name {
		return fmt.Errorf("network mode %q must name another container of the pod", c.NetworkMode)
	}
	if _, chained := JoinedContainer(peerMode); chained {
		return fmt.Errorf("network mode %q names a container that joins another container itself", c.NetworkMode)
	}
	return nil
}

func (c ContainerSpec) validateNetworkNames() error {
	for _, alias := range c.NetworkAliases {
		if !validNetworkName(alias) {
			return fmt.Errorf("network alias %q is not a DNS name", alias)
		}
	}
	return nil
}

func JoinedContainer(networkMode string) (string, bool) {
	return strings.CutPrefix(networkMode, ContainerNetworkServicePrefix)
}

func validNetworkName(name string) bool {
	return len(name) <= maxDomainNameLength && networkNamePattern.MatchString(name)
}

const unlimitedUlimit = -1

func (c ContainerSpec) validateLimits() error {
	if c.ShmSizeBytes < 0 {
		return errors.New("the shared memory size must not be negative")
	}
	switch c.Seccomp {
	case "", SeccompDefault, SeccompUnconfined:
	default:
		return fmt.Errorf("unsupported seccomp profile %q", c.Seccomp)
	}
	for _, limit := range c.Ulimits {
		if strings.TrimSpace(limit.Name) == "" || !limit.valid() {
			return fmt.Errorf("ulimit %q needs a name and a soft limit up to the hard limit, where %d means unlimited", limit.Name, unlimitedUlimit)
		}
	}
	return c.validateReferences()
}

func (u Ulimit) valid() bool {
	if u.Hard == unlimitedUlimit {
		return u.Soft >= unlimitedUlimit
	}
	return u.Soft >= 0 && u.Soft <= u.Hard
}

func (c ContainerSpec) validateReferences() error {
	if slices.ContainsFunc(slices.Concat(c.CapAdd, c.CapDrop), func(name string) bool { return strings.TrimSpace(name) == "" }) {
		return errors.New("capability names must not be empty")
	}
	for _, references := range []map[string]string{c.SecretEnv, c.SecretArguments} {
		for name, key := range references {
			if name == "" || key == "" {
				return errors.New("secret references need a name and a key")
			}
		}
	}
	return nil
}

func (m ContainerMount) validate() error {
	if !path.IsAbs(m.Target) || path.Clean(m.Target) != m.Target || m.Target == "/" {
		return fmt.Errorf("mount target %q must be a clean absolute path below /", m.Target)
	}
	switch m.Kind {
	case ContainerMountDataVolume:
		if !IsCleanRelativePath(m.Source) {
			return fmt.Errorf("%s mount on %s needs a clean relative source", m.Kind, m.Target)
		}
	case ContainerMountDirectory:
	case ContainerMountFile, ContainerMountTmpfs, ContainerMountDockerSocket:
		if len(m.Files) > 0 {
			return fmt.Errorf("%s mount on %s cannot hold files", m.Kind, m.Target)
		}
	default:
		return fmt.Errorf("unsupported mount kind %q", m.Kind)
	}
	for _, file := range m.Files {
		if !IsCleanRelativePath(file.Path) {
			return fmt.Errorf("file %q of the mount on %s must be a clean relative path", file.Path, m.Target)
		}
	}
	return m.validateImageFiles()
}

func (m ContainerMount) validateImageFiles() error {
	if m.ImageFiles == nil {
		return nil
	}
	if source := m.ImageFiles.Path; (source != currentDirectory && !IsCleanRelativePath(source)) || m.ImageFiles.Digest == "" {
		return fmt.Errorf("the image files of the mount on %s need a clean relative path and a digest", m.Target)
	}
	if m.Kind == ContainerMountTmpfs || m.Kind == ContainerMountDockerSocket {
		return fmt.Errorf("%s mount on %s cannot hold image files", m.Kind, m.Target)
	}
	if m.Content != "" || len(m.Files) > 0 {
		return fmt.Errorf("the mount on %s takes its content from the files image and from the request", m.Target)
	}
	return nil
}

func (p PodSpec) validatePorts(networkModes map[string]string) error {
	guestPorts := make(map[podPortKey]struct{}, len(p.Ports))
	containerPorts := make(map[podPortKey]struct{}, len(p.Ports))
	for _, port := range p.Ports {
		if err := port.validateTarget(networkModes); err != nil {
			return err
		}
		if err := errors.Join(guest.ValidatePort(port.ContainerPort), guest.ValidatePort(port.GuestPort)); err != nil {
			return err
		}
		if port.Protocol != PortTCP && port.Protocol != PortUDP {
			return fmt.Errorf("port protocol must be %q or %q", PortTCP, PortUDP)
		}
		guestKey := podPortKey{port: port.GuestPort, protocol: port.Protocol}
		containerKey := podPortKey{container: port.Container, port: port.ContainerPort, protocol: port.Protocol}
		if _, exists := guestPorts[guestKey]; exists {
			return fmt.Errorf("guest port %d/%s is exposed twice", port.GuestPort, port.Protocol)
		}
		if _, exists := containerPorts[containerKey]; exists {
			return fmt.Errorf("container port %s:%d/%s is exposed twice", port.Container, port.ContainerPort, port.Protocol)
		}
		guestPorts[guestKey] = struct{}{}
		containerPorts[containerKey] = struct{}{}
	}
	return nil
}

func (port PodPort) validateTarget(networkModes map[string]string) error {
	networkMode, exists := networkModes[port.Container]
	if !exists {
		return fmt.Errorf("port %d names unknown container %q", port.ContainerPort, port.Container)
	}
	if peer, joins := JoinedContainer(networkMode); joins {
		networkMode = networkModes[peer]
	}
	if networkMode == ContainerNetworkNone {
		return fmt.Errorf("port %d names container %q, which has no network", port.ContainerPort, port.Container)
	}
	return nil
}

func (p PodSpec) validateSearchDomains() error {
	if len(p.SearchDomains) > maxSearchDomains {
		return fmt.Errorf("a pod has at most %d search domains", maxSearchDomains)
	}
	for _, domain := range p.SearchDomains {
		if len(domain) > maxDomainNameLength || !domainNamePattern.MatchString(domain) {
			return fmt.Errorf("search domain %q is not a lowercase DNS name", domain)
		}
	}
	return nil
}

func (p PodSpec) validateHosts() error {
	for _, host := range p.Hosts {
		if _, err := netip.ParseAddr(host.Address); err != nil {
			return fmt.Errorf("host alias address %q: %w", host.Address, err)
		}
		if len(host.Hostnames) == 0 {
			return fmt.Errorf("host alias %s needs at least one hostname", host.Address)
		}
		if index := slices.IndexFunc(host.Hostnames, func(hostname string) bool { return !validNetworkName(hostname) }); index >= 0 {
			return fmt.Errorf("host alias %s has an invalid hostname %q", host.Address, host.Hostnames[index])
		}
	}
	return nil
}
