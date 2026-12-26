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
	"strings"
	"text/tabwriter"
)

const imageListSeparator = ","

func list(ctx context.Context, arguments []string) (returnErr error) {
	var target sessionFlags
	flags := newFlagSet("ls")
	target.register(flags)
	if err := flags.Parse(arguments); err != nil {
		return errors.Join(errUsage, err)
	}
	current, err := openSession(ctx, target)
	if err != nil {
		return err
	}
	defer func() { returnErr = errors.Join(returnErr, current.close(ctx)) }()
	observations, err := current.engine.Instances().List(ctx)
	if err != nil {
		return err
	}
	table := tabwriter.NewWriter(os.Stdout, tableMinWidth, tableTabWidth, tablePadding, tablePadChar, 0)
	if _, err := fmt.Fprintln(table, "ID\tSTATE\tIMAGE"); err != nil {
		return err
	}
	for _, observation := range observations {
		if _, err := fmt.Fprintf(table, "%s\t%s\t%s\n", observation.ID, observation.Info.State, strings.Join(observation.Images, imageListSeparator)); err != nil {
			return err
		}
	}
	return table.Flush()
}
