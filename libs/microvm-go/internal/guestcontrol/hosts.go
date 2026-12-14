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
	"bufio"
	"errors"
	"fmt"
	"net/http"
	"net/netip"
	"os"
	"regexp"
	"slices"
	"strings"

	"github.com/labstack/echo/v5"
	"github.com/snapflowio/microvm-go/internal/fileio"
)

const (
	managedHostsPath   = "/etc/hosts"
	managedHostsStart  = "# snapflow-managed-hosts: begin"
	managedHostsEnd    = "# snapflow-managed-hosts: end"
	hostnameHostsStart = "# snapflow-hostname: begin"
	hostnameHostsEnd   = "# snapflow-hostname: end"
	hostnameAddress    = "127.0.1.1"
	maxManagedHosts    = 8
	maxHostAliases     = 4
	maxHostAliasLength = 253
	loopbackHostname   = "localhost"
	loopbackHostsBlock = "127.0.0.1\tlocalhost\n::1\tlocalhost ip6-localhost ip6-loopback\n"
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
	scanner := bufio.NewScanner(strings.NewReader(base))
	for scanner.Scan() {
		fields := strings.Fields(scanner.Text())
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

var hostAliasPattern = regexp.MustCompile(`^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$`)

func (s *Server) applyHosts(c *echo.Context) error {
	request := ApplyHostsRequest{}
	if err := decodeBoundedJSON(c, &request, maxHostsRequestBytes); err != nil {
		return writeProblem(c, http.StatusBadRequest, "HOSTS_INVALID", "Managed hosts request is invalid", false, nil)
	}
	if err := ValidateHostsEntries(request.Entries); err != nil {
		return writeProblem(c, http.StatusBadRequest, "HOSTS_INVALID", "Managed hosts request is invalid", false, nil)
	}
	if err := WriteManagedHosts(managedHostsPath, request.Entries); err != nil {
		return internalError(fmt.Errorf("apply managed hosts: %w", err))
	}
	return c.NoContent(http.StatusNoContent)
}

func ValidateHostsEntries(entries []HostsEntry) error {
	if len(entries) > maxManagedHosts {
		return fmt.Errorf("managed hosts exceeds %d entries", maxManagedHosts)
	}
	seenAliases := make(map[string]struct{})
	for _, entry := range entries {
		if err := validateHostsEntry(entry, seenAliases); err != nil {
			return err
		}
	}
	return nil
}

func validateHostsEntry(entry HostsEntry, seenAliases map[string]struct{}) error {
	address, err := netip.ParseAddr(entry.Address)
	if err != nil || !address.Is4() {
		return fmt.Errorf("managed host address %q is not IPv4", entry.Address)
	}
	if len(entry.Aliases) == 0 || len(entry.Aliases) > maxHostAliases {
		return fmt.Errorf("managed host must contain between one and %d aliases", maxHostAliases)
	}
	for _, alias := range entry.Aliases {
		if len(alias) > maxHostAliasLength || !hostAliasPattern.MatchString(alias) {
			return fmt.Errorf("managed host alias %q is invalid", alias)
		}
		if _, exists := seenAliases[alias]; exists {
			return fmt.Errorf("managed host alias %q is duplicated", alias)
		}
		seenAliases[alias] = struct{}{}
	}
	return nil
}

func WriteManagedHosts(path string, entries []HostsEntry) error {
	if err := ValidateHostsEntries(entries); err != nil {
		return err
	}
	file, err := readHostsFile(path)
	if err != nil {
		return err
	}
	entries = slices.Clone(entries)
	slices.SortFunc(entries, func(left, right HostsEntry) int { return strings.Compare(left.Address, right.Address) })
	lines := make([]string, 0, len(entries))
	for _, entry := range entries {
		lines = append(lines, entry.Address+"\t"+strings.Join(entry.Aliases, " "))
	}
	file.blocks[managedHostsStart] = lines
	return writeHostsFile(path, file)
}

func writeHostnameHosts(path, hostname string) error {
	file, err := readHostsFile(path)
	if err != nil {
		return err
	}
	file.blocks[hostnameHostsStart] = nil
	if hostname != "" && !mapsName(file.base, hostname) {
		file.blocks[hostnameHostsStart] = []string{hostnameAddress + "\t" + hostname}
	}
	return writeHostsFile(path, file)
}

func readHostsFile(path string) (hostsFile, error) {
	data, err := os.ReadFile(path)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return hostsFile{}, fmt.Errorf("read hosts file: %w", err)
	}
	return parseHostsFile(string(data))
}

func writeHostsFile(path string, file hostsFile) error {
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
	if err := fileio.WriteAtomic(path, []byte(builder.String()), fileio.SharedFile); err != nil {
		return err
	}
	return fileio.SyncPaths(path)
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

func parseHostsFile(contents string) (hostsFile, error) {
	file := hostsFile{blocks: make(map[string][]string)}
	var base strings.Builder
	var open *hostsBlock
	scanner := bufio.NewScanner(strings.NewReader(contents))
	for scanner.Scan() {
		line := scanner.Text()
		block, isStart, isEnd := hostsBlockMarker(line)
		switch {
		case open != nil && isEnd && block == *open:
			open = nil
		case open != nil && (isStart || isEnd):
			return hostsFile{}, errors.New("hosts file contains an unterminated managed block")
		case open != nil:
			file.blocks[open.start] = append(file.blocks[open.start], line)
		case isStart:
			if _, seen := file.blocks[block.start]; seen {
				return hostsFile{}, errors.New("hosts file contains a duplicated managed block")
			}
			file.blocks[block.start] = []string{}
			open = &block
		case isEnd:
			return hostsFile{}, errors.New("hosts file contains an unmatched managed block terminator")
		default:
			base.WriteString(line)
			base.WriteByte('\n')
		}
	}
	if err := scanner.Err(); err != nil {
		return hostsFile{}, fmt.Errorf("scan hosts file: %w", err)
	}
	if open != nil {
		return hostsFile{}, errors.New("hosts file contains an unterminated managed block")
	}
	file.base = base.String()
	return file, nil
}
