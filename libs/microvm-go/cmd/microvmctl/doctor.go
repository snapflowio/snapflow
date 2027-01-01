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

package main

import (
	"context"
	"errors"
	"fmt"
	"os"
	"text/tabwriter"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/preflight"
)

const (
	tableMinWidth = 0
	tableTabWidth = 4
	tablePadding  = 2
	tablePadChar  = ' '
)

const (
	snapshotsCheck = "snapshots"
	templatesCheck = "templates"
)

type doctorCheck struct {
	name   string
	passed bool
}

var errChecksFailed = errors.New("one or more machine checks failed")

func doctor(ctx context.Context, arguments []string) error {
	var common commonFlags
	flags := newFlagSet("doctor")
	common.register(flags)
	if err := flags.Parse(arguments); err != nil {
		return errors.Join(errUsage, err)
	}
	dataDir, err := common.absoluteDataDir()
	if err != nil {
		return err
	}
	isolation, err := common.selectIsolation(dataDir)
	if err != nil {
		return err
	}
	report, err := preflight.Run(ctx, preflight.Config{DataDir: dataDir, Isolation: isolation})
	if err != nil {
		return err
	}
	checks := doctorChecks(report, isolation)
	table := tabwriter.NewWriter(os.Stdout, tableMinWidth, tableTabWidth, tablePadding, tablePadChar, 0)
	failed := false
	for _, check := range checks {
		outcome := outcomeOK
		if !check.passed {
			outcome, failed = outcomeFailed, true
		}
		if _, err := fmt.Fprintf(table, "%s\t%s\n", check.name, outcome); err != nil {
			return err
		}
	}
	for _, warning := range report.Warnings {
		if _, err := fmt.Fprintf(table, "warning\t%s\n", warning); err != nil {
			return err
		}
	}
	if err := table.Flush(); err != nil {
		return err
	}
	if failed {
		return errChecksFailed
	}
	return nil
}

func doctorChecks(report preflight.Report, isolation microvm.Isolation) []doctorCheck {
	var checks []doctorCheck
	for _, requirement := range report.Requirements {
		checks = append(checks, doctorCheck{name: requirement.Check, passed: requirement.Met || !requirement.Required})
	}
	if isolation == microvm.IsolationGVisor {
		return checks
	}
	return append(checks,
		doctorCheck{name: snapshotsCheck, passed: report.SnapshotAvailable},
		doctorCheck{name: templatesCheck, passed: report.TemplateAvailable},
	)
}
