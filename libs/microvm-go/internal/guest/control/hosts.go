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

package guestcontrol

import (
	"errors"
	"fmt"
	"net/netip"
	"os"
	"slices"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

const (
	managedHostsPath    = "etc/hosts"
	managedHostsStart   = "# snapflow-managed-hosts: begin"
	managedHostsEnd     = "# snapflow-managed-hosts: end"
	hostnameHostsStart  = "# snapflow-hostname: begin"
	hostnameHostsEnd    = "# snapflow-hostname: end"
	loopbackHostname    = "localhost"
	hostsFieldSeparator = "\t"
	loopbackHostsBlock  = "127.0.0.1\tlocalhost\n::1\tlocalhost ip6-localhost ip6-loopback\n"
)

type hostsBlock struct {
	start string
	end   string
}

func hostsBlocks() []hostsBlock {
	return []hostsBlock{
		{start: hostnameHostsStart, end: hostnameHostsEnd},
		{start: managedHostsStart, end: managedHostsEnd},
	}
}

type hostsFile struct {
	base   string
	blocks map[string][]string
}

func mapsName(base, name string) bool {
	for line := range strings.Lines(base) {
		fields := strings.Fields(line)
		if len(fields) > 1 && !strings.HasPrefix(fields[0], "#") && slices.Contains(fields[1:], name) {
			return true
		}
	}
	return false
}

func withLoopback(base string) string {
	if mapsName(base, loopbackHostname) {
		return base
	}
	return loopbackHostsBlock + base
}

func WithBaseRoot(operation func(*os.Root) error) error {
	root, err := os.OpenRoot(guestRootPath)
	if err != nil {
		return fmt.Errorf("open the guest base root: %w", err)
	}
	return errors.Join(operation(root), root.Close())
}

func WriteManagedHosts(root *os.Root, entries []microvm.HostAlias) error {
	file, err := readHostsFile(root)
	if err != nil {
		return err
	}
	entries = slices.Clone(entries)
	slices.SortFunc(entries, func(left, right microvm.HostAlias) int { return strings.Compare(left.Address, right.Address) })
	lines := make([]string, 0, len(entries))
	for _, entry := range entries {
		lines = append(lines, entry.Address+hostsFieldSeparator+strings.Join(entry.Hostnames, " "))
	}
	file.blocks[managedHostsStart] = lines
	return writeHostsFile(root, file)
}

func readHostsFile(root *os.Root) (hostsFile, error) {
	info, err := root.Lstat(managedHostsPath)
	if errors.Is(err, os.ErrNotExist) || (err == nil && !info.Mode().IsRegular()) {
		return parseHostsFile(""), nil
	}
	if err != nil {
		return hostsFile{}, fmt.Errorf("inspect hosts file: %w", err)
	}
	data, err := root.ReadFile(managedHostsPath)
	if err != nil {
		return hostsFile{}, fmt.Errorf("read hosts file: %w", err)
	}
	return parseHostsFile(string(data)), nil
}

func writeHostsFile(root *os.Root, file hostsFile) error {
	var builder strings.Builder
	builder.WriteString(strings.TrimRight(withLoopback(file.base), "\n"))
	builder.WriteByte('\n')
	for _, block := range hostsBlocks() {
		lines := file.blocks[block.start]
		if len(lines) == 0 {
			continue
		}
		builder.WriteString(block.start)
		builder.WriteByte('\n')
		for _, line := range lines {
			builder.WriteString(line)
			builder.WriteByte('\n')
		}
		builder.WriteString(block.end)
		builder.WriteByte('\n')
	}
	return fileio.ReplaceIn(root, managedHostsPath, []byte(builder.String()), fileio.SharedFile)
}

func hostsBlockMarker(line string) (hostsBlock, bool, bool) {
	for _, block := range hostsBlocks() {
		switch line {
		case block.start:
			return block, true, false
		case block.end:
			return block, false, true
		}
	}
	return hostsBlock{}, false, false
}

func parseHostsFile(contents string) hostsFile {
	file := hostsFile{blocks: make(map[string][]string)}
	var base strings.Builder
	lines := make([]string, 0, strings.Count(contents, "\n")+1)
	for line := range strings.Lines(contents) {
		lines = append(lines, strings.TrimRight(line, "\r\n"))
	}
	for index := 0; index < len(lines); index++ {
		block, isStart, isEnd := hostsBlockMarker(lines[index])
		switch {
		case isStart:
			length := managedLines(lines[index+1:], block)
			file.blocks[block.start] = lines[index+1 : index+1+length]
			index += length
		case !isEnd:
			base.WriteString(lines[index])
			base.WriteByte('\n')
		}
	}
	file.base = base.String()
	return file
}

func managedLines(lines []string, block hostsBlock) int {
	marker := slices.IndexFunc(lines, func(line string) bool {
		_, isStart, isEnd := hostsBlockMarker(line)
		return isStart || isEnd
	})
	if marker >= 0 && lines[marker] == block.end {
		return marker
	}
	foreign := slices.IndexFunc(lines, func(line string) bool { return !isManagedHostsLine(line) })
	if foreign < 0 {
		return len(lines)
	}
	return foreign
}

func isManagedHostsLine(line string) bool {
	address, names, found := strings.Cut(line, hostsFieldSeparator)
	if !found || names == "" {
		return false
	}
	_, err := netip.ParseAddr(address)
	return err == nil
}
