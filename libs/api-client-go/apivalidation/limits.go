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

package apivalidation

import (
	"fmt"
	"math"

	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

func MaximumLength(component, property string) (int, error) {
	document, err := apiclient.GetSpec()
	if err != nil {
		return 0, fmt.Errorf("load the embedded API contract: %w", err)
	}
	schema := document.Components.Schemas[component]
	if schema == nil || schema.Value == nil {
		return 0, fmt.Errorf("the API contract has no %s schema", component)
	}
	field := schema.Value.Properties[property]
	if field == nil || field.Value == nil || field.Value.MaxLength == nil {
		return 0, fmt.Errorf("the API contract bounds no %s.%s length", component, property)
	}
	if *field.Value.MaxLength > math.MaxInt32 {
		return 0, fmt.Errorf("the API contract bound of %s.%s is out of range", component, property)
	}
	return int(*field.Value.MaxLength), nil
}
