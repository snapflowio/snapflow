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

package preflight

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strings"

	"github.com/snapflowio/common-go/pkg/trustedpath"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/datadir"
	"github.com/snapflowio/microvm-go/internal/vmsocket"
)

const (
	socketLayoutProbeID = "00000000-0000-4000-8000-000000000000"
	dataDirMode         = 0o755
)

func loggerOrDiscard(logger *slog.Logger) *slog.Logger {
	if logger == nil {
		return slog.New(slog.DiscardHandler)
	}
	return logger
}

type Config struct {
	DataDir   string
	Isolation microvm.Isolation
}

type Report struct {
	HypervisorAvailable bool
	SnapshotAvailable   bool
	TemplateAvailable   bool
	CgroupV2Available   bool
	DataDir             string
	Requirements        []Requirement
	Warnings            []string
}

func Run(ctx context.Context, config Config) (Report, error) {
	report := Report{DataDir: strings.TrimSpace(config.DataDir)}
	if report.DataDir == "" {
		return report, errors.New("microvm data dir is required")
	}
	if err := validateSocketLayout(datadir.New(report.DataDir)); err != nil {
		return report, err
	}
	if err := trustedpath.Create(report.DataDir, dataDirMode); err != nil {
		return report, fmt.Errorf("create microvm data dir %s: %w", report.DataDir, err)
	}
	report.checkMachine(ctx, config)
	return report, nil
}

func validateSocketLayout(paths datadir.Layout) error {
	if err := vmsocket.ValidateUnixPath(paths.InstanceAPISocket(socketLayoutProbeID)); err != nil {
		return fmt.Errorf("validate VMM socket layout: %w", err)
	}
	return nil
}

func (report *Report) passes(err error) bool {
	report.warn(err)
	return err == nil
}

func (report *Report) warn(err error) {
	if err != nil {
		report.Warnings = append(report.Warnings, err.Error())
	}
}
