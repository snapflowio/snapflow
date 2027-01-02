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
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"github.com/snapflowio/microvm-go/internal/fs/ext4"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/fs/fsmaintenance"
	"golang.org/x/mod/semver"
)

const (
	MinimumUtilsVersion   = "1.9.4"
	erofsVersionTimeout   = 10 * time.Second
	semverPrefix          = "v"
	temporaryDirectoryEnv = "TMPDIR="
)

var erofsVersionPattern = regexp.MustCompile(`\(erofs-utils\)\s+(\d+)\.(\d+)(?:\.(\d+))?`)

type BuildRequest struct {
	DiskPath       string
	WorkDir        string
	FilesystemUUID string
	ContentLimit   int64
	Stream         func(io.Writer) error
}

type Builder interface {
	Build(ctx context.Context, build BuildRequest) (int64, error)
	ContentCapacity(ctx context.Context, wanted int64) int64
}

type Config struct {
	Path string
}

type Formatter struct {
	builder        Builder
	keepAttributes bool
}

type machineBuilder struct {
	path string
}

func NewFormatter(ctx context.Context, cfg Config) (*Formatter, error) {
	path := strings.TrimSpace(cfg.Path)
	if path == "" || !filepath.IsAbs(path) {
		return nil, fmt.Errorf("mkfs.erofs path %q must be absolute", cfg.Path)
	}
	path = filepath.Clean(path)
	version, err := probeErofsUtilsVersion(ctx, path)
	if err != nil {
		return nil, err
	}
	if !semver.IsValid(semverPrefix + version) {
		return nil, fmt.Errorf("mkfs.erofs %s reported an invalid erofs-utils version %q", path, version)
	}
	if semver.Compare(semverPrefix+version, semverPrefix+MinimumUtilsVersion) < 0 {
		return nil, fmt.Errorf("mkfs.erofs %s is erofs-utils %s; at least %s is required", path, version, MinimumUtilsVersion)
	}
	return &Formatter{builder: machineBuilder{path: path}, keepAttributes: true}, nil
}

func NewIsolatedFormatter(builder Builder, keepAttributes bool) *Formatter {
	return &Formatter{builder: builder, keepAttributes: keepAttributes}
}

func (f *Formatter) Build(ctx context.Context, build BuildRequest) error {
	if _, err := f.builder.Build(ctx, build); err != nil {
		return err
	}
	_, err := alignDiskFile(build.DiskPath)
	return err
}

func (machineBuilder) ContentCapacity(context.Context, int64) int64 {
	return streamLimit(maximumImageContentBytes)
}

func (builder machineBuilder) Build(ctx context.Context, build BuildRequest) (int64, error) {
	commandContext, cancel := context.WithCancel(ctx)
	defer cancel()
	command := exec.CommandContext(commandContext, builder.path, fsmaintenance.MkfsErofsTarArguments(build.FilesystemUUID, build.DiskPath, false)...)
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
	err = errors.Join(build.Stream(stdin), fileio.Close(stdin, "mkfs.erofs input"))
	if err != nil {
		cancel()
	}
	if waitErr := command.Wait(); waitErr != nil {
		err = errors.Join(err, fmt.Errorf("mkfs.erofs: %w", ext4.MkfsFailure(waitErr, diagnostics.String())))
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
