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

	"github.com/snapflowio/microvm-go/guest"
)

const (
	bundlesFormatTable = "table"
	bundlesFormatEnv   = "env"
	shellQuote         = "'"
	shellQuoteEscaped  = `'\''`
	listSeparator      = ","
)

var errBundlesFormat = fmt.Errorf("--format must be %s or %s", bundlesFormatTable, bundlesFormatEnv)

func bundles(_ context.Context, arguments []string) error {
	flags := newFlagSet("bundles")
	format := flags.String("format", bundlesFormatTable, "output format: "+bundlesFormatTable+" or "+bundlesFormatEnv)
	if err := flags.Parse(arguments); err != nil {
		return errors.Join(errUsage, err)
	}
	if *format != bundlesFormatTable && *format != bundlesFormatEnv {
		return fmt.Errorf("%w: %w", errUsage, errBundlesFormat)
	}
	selected, err := bundleSources(flags.Args())
	if err != nil {
		return err
	}
	if err := guest.ValidateBundles(selected); err != nil {
		return fmt.Errorf("validate guest bundles: %w", err)
	}
	if *format == bundlesFormatEnv {
		return printBundlesEnv(selected)
	}
	return printBundlesTable(selected)
}

func bundleSources(paths []string) ([]guest.Bundle, error) {
	if len(paths) == 0 {
		selected, err := guestBundles()
		if err != nil {
			return nil, err
		}
		if len(selected) == 0 {
			return nil, fmt.Errorf("%w: pass guest bundle JSON files or set %s", errUsage, envGuestBundles)
		}
		return selected, nil
	}
	var selected []guest.Bundle
	for _, path := range paths {
		encoded, err := os.ReadFile(path)
		if err != nil {
			return nil, fmt.Errorf("read guest bundles: %w", err)
		}
		decoded, err := decodeGuestBundles(encoded, path)
		if err != nil {
			return nil, err
		}
		selected = append(selected, decoded...)
	}
	return selected, nil
}

func printBundlesEnv(selected []guest.Bundle) error {
	encoded, err := encodeGuestBundles(selected)
	if err != nil {
		return err
	}
	quoted := shellQuote + strings.ReplaceAll(encoded, shellQuote, shellQuoteEscaped) + shellQuote
	_, err = fmt.Printf("export %s=%s\n", envGuestBundles, quoted)
	return err
}

func printBundlesTable(selected []guest.Bundle) error {
	table := tabwriter.NewWriter(os.Stdout, tableMinWidth, tableTabWidth, tablePadding, tablePadChar, 0)
	if _, err := fmt.Fprintln(table, "NAME\tVERSION\tREQUIRED\tCAPABILITIES\tCOMPONENTS\tMOUNT\tIMAGE"); err != nil {
		return err
	}
	for _, bundle := range selected {
		capabilities := make([]string, len(bundle.Capabilities))
		for index, capability := range bundle.Capabilities {
			capabilities[index] = string(capability)
		}
		components := make([]string, len(bundle.Components))
		for index, component := range bundle.Components {
			components[index] = component.Name
		}
		if _, err := fmt.Fprintf(table, "%s\t%s\t%t\t%s\t%s\t%s\t%s\n",
			bundle.Name, bundle.Version, bundle.Required,
			strings.Join(capabilities, listSeparator), strings.Join(components, listSeparator),
			bundle.MountPath, bundle.Image,
		); err != nil {
			return err
		}
	}
	return table.Flush()
}
