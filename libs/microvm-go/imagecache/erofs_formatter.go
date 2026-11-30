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

package imagecache

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/snapflowio/microvm-go/internal/fsmaintenance"
	"github.com/snapflowio/microvm-go/internal/hosttool"
	"github.com/snapflowio/microvm-go/internal/resourcecleanup"
)

const (
	MinimumErofsUtilsVersion = "1.9.4"
	erofsVersionTimeout      = 10 * time.Second
	erofsVersionComponents   = 3
	temporaryDirectoryEnv    = "TMPDIR="
)

var erofsVersionPattern = regexp.MustCompile(`\(erofs-utils\)\s+(\d+)\.(\d+)(?:\.(\d+))?`)

type ErofsBuild struct {
	DiskPath       string
	WorkDir        string
	FilesystemUUID string
	ContentLimit   int64
	Stream         func(io.Writer) error
}

type ErofsBuilder interface {
	BuildErofs(ctx context.Context, build ErofsBuild) (int64, error)
	ContentCapacity() int64
}

type ErofsFormatterConfig struct {
	Path string
}

type ErofsFormatter struct {
	builder ErofsBuilder
}

type hostErofsBuilder struct {
	path string
}

func NewErofsFormatter(ctx context.Context, cfg ErofsFormatterConfig) (*ErofsFormatter, error) {
	path := strings.TrimSpace(cfg.Path)
	if path == "" || !filepath.IsAbs(path) {
		return nil, fmt.Errorf("mkfs.erofs path %q must be absolute", cfg.Path)
	}
	path = filepath.Clean(path)
	version, err := probeErofsUtilsVersion(ctx, path)
	if err != nil {
		return nil, err
	}
	supported, err := versionAtLeast(version, MinimumErofsUtilsVersion)
	if err != nil {
		return nil, err
	}
	if !supported {
		return nil, fmt.Errorf("mkfs.erofs %s is erofs-utils %s; at least %s is required", path, version, MinimumErofsUtilsVersion)
	}
	return &ErofsFormatter{builder: hostErofsBuilder{path: path}}, nil
}

func NewIsolatedErofsFormatter(builder ErofsBuilder) *ErofsFormatter {
	return &ErofsFormatter{builder: builder}
}

func (hostErofsBuilder) ContentCapacity() int64 {
	return streamLimit(maximumImageContentBytes)
}

func (builder hostErofsBuilder) BuildErofs(ctx context.Context, build ErofsBuild) (int64, error) {
	commandContext, cancel := context.WithCancel(ctx)
	defer cancel()
	command := exec.CommandContext(commandContext, builder.path, fsmaintenance.MkfsErofsTarArguments(build.FilesystemUUID, build.DiskPath)...)
	command.Env = []string{temporaryDirectoryEnv + build.WorkDir}
	diagnostics := fsmaintenance.NewBoundedOutput()
	command.Stdout, command.Stderr = diagnostics, diagnostics
	stdin, err := command.StdinPipe()
	if err != nil {
		return 0, fmt.Errorf("open mkfs.erofs input: %w", err)
	}
	if err := command.Start(); err != nil {
		return 0, fmt.Errorf("start mkfs.erofs: %w", err)
	}
	err = errors.Join(build.Stream(stdin), resourcecleanup.Wrap("close mkfs.erofs input", stdin.Close()))
	if err != nil {
		cancel()
	}
	if waitErr := command.Wait(); waitErr != nil {
		err = errors.Join(err, fmt.Errorf("mkfs.erofs: %w", hosttool.Failure(waitErr, diagnostics.String())))
	}
	if err != nil {
		return 0, err
	}
	info, err := os.Stat(build.DiskPath)
	if err != nil {
		return 0, fmt.Errorf("stat the EROFS image: %w", err)
	}
	return info.Size(), nil
}

func probeErofsUtilsVersion(ctx context.Context, path string) (string, error) {
	ctx, cancel := context.WithTimeout(ctx, erofsVersionTimeout)
	defer cancel()
	output, err := exec.CommandContext(ctx, path, "--version").CombinedOutput()
	if err != nil {
		return "", fmt.Errorf("run %s --version: %w: %s", path, err, strings.TrimSpace(string(output)))
	}
	match := erofsVersionPattern.FindStringSubmatch(string(output))
	if match == nil {
		return "", fmt.Errorf("%s did not report an erofs-utils version: %s", path, strings.TrimSpace(string(output)))
	}
	if match[3] == "" {
		match[3] = "0"
	}
	return strings.Join(match[1:], "."), nil
}

func versionAtLeast(version, minimum string) (bool, error) {
	actual, err := parseVersion(version)
	if err != nil {
		return false, err
	}
	required, err := parseVersion(minimum)
	if err != nil {
		return false, err
	}
	for index := range actual {
		if actual[index] != required[index] {
			return actual[index] > required[index], nil
		}
	}
	return true, nil
}

func parseVersion(value string) ([erofsVersionComponents]int, error) {
	var parsed [erofsVersionComponents]int
	parts := strings.Split(value, ".")
	if len(parts) != erofsVersionComponents {
		return parsed, fmt.Errorf("version %q is not major.minor.patch", value)
	}
	for index, part := range parts {
		number, err := strconv.Atoi(part)
		if err != nil || number < 0 {
			return parsed, errors.Join(fmt.Errorf("version %q has an invalid component %q", value, part), err)
		}
		parsed[index] = number
	}
	return parsed, nil
}
