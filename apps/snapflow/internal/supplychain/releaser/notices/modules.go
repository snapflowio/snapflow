// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

//go:build linux

package notices

import (
	"bytes"
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"slices"
	"strings"
)

const (
	firstPartyPrefix = "github.com/snapflowio/"
	hostProgram      = "./apps/snapflow/cmd/snapflow"
	guestProgram     = "./libs/microvm-go/cmd/guest-init"
)

type target struct {
	system       string
	architecture string
	packages     []string
}

func shippedTargets() []target {
	return []target{
		{system: "linux", architecture: "amd64", packages: []string{hostProgram, guestProgram}},
		{system: "linux", architecture: "arm64", packages: []string{hostProgram, guestProgram}},
		{system: "windows", architecture: "amd64", packages: []string{hostProgram}},
	}
}

type Module struct {
	Path    string
	Version string
	Dir     string
}

type listedPackage struct {
	Module *Module
}

func listModules(ctx context.Context, workspaceRoot string) ([]Module, error) {
	var modules []Module
	for _, shipped := range shippedTargets() {
		listed, err := shipped.modules(ctx, workspaceRoot)
		if err != nil {
			return nil, err
		}
		modules = append(modules, listed...)
	}
	return uniqueSorted(modules), nil
}

func (shipped target) modules(ctx context.Context, workspaceRoot string) ([]Module, error) {
	command := exec.CommandContext(ctx, "go", append([]string{"list", "-deps", "-json=Module"}, shipped.packages...)...)
	command.Dir = workspaceRoot
	command.Env = append(os.Environ(), "CGO_ENABLED=0", "GOOS="+shipped.system, "GOARCH="+shipped.architecture)
	command.Stderr = os.Stderr
	output, err := command.Output()
	if err != nil {
		return nil, fmt.Errorf("list %s/%s dependencies: %w", shipped.system, shipped.architecture, err)
	}
	modules, err := decodeModules(bytes.NewReader(output))
	if err != nil {
		return nil, fmt.Errorf("decode %s/%s dependencies: %w", shipped.system, shipped.architecture, err)
	}
	return modules, nil
}

func decodeModules(stream io.Reader) ([]Module, error) {
	decoder := json.NewDecoder(stream)
	var modules []Module
	for {
		var listed listedPackage
		err := decoder.Decode(&listed)
		if errors.Is(err, io.EOF) {
			return modules, nil
		}
		if err != nil {
			return nil, fmt.Errorf("decode go list package: %w", err)
		}
		if listed.Module != nil && !strings.HasPrefix(listed.Module.Path, firstPartyPrefix) {
			modules = append(modules, *listed.Module)
		}
	}
}

func uniqueSorted(modules []Module) []Module {
	sorted := slices.Clone(modules)
	slices.SortFunc(sorted, compareModules)
	return slices.CompactFunc(sorted, func(left, right Module) bool {
		return compareModules(left, right) == 0
	})
}

func compareModules(left, right Module) int {
	return cmp.Or(strings.Compare(left.Path, right.Path), strings.Compare(left.Version, right.Version))
}
