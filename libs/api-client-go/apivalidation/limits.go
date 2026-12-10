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
	"sync"

	"github.com/getkin/kin-openapi/openapi3"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

var contract = sync.OnceValues(apiclient.GetSpec) //nolint:gochecknoglobals // the embedded contract is immutable, so one parse serves every limit lookup in the process

func MaximumLength(component, property string) (int, error) {
	field, err := contractProperty(component, property)
	if err != nil {
		return 0, err
	}
	if field.MaxLength == nil {
		return 0, fmt.Errorf("the API contract bounds no %s.%s length", component, property)
	}
	return contractBound(component, property, *field.MaxLength)
}

func MaximumItems(component, property string) (int, error) {
	field, err := contractProperty(component, property)
	if err != nil {
		return 0, err
	}
	if field.MaxItems == nil {
		return 0, fmt.Errorf("the API contract bounds no %s.%s item count", component, property)
	}
	return contractBound(component, property, *field.MaxItems)
}

func contractProperty(component, property string) (*openapi3.Schema, error) {
	document, err := contract()
	if err != nil {
		return nil, fmt.Errorf("load the embedded API contract: %w", err)
	}
	schema := document.Components.Schemas[component]
	if schema == nil || schema.Value == nil {
		return nil, fmt.Errorf("the API contract has no %s schema", component)
	}
	field := schema.Value.Properties[property]
	if field == nil || field.Value == nil {
		return nil, fmt.Errorf("the API contract has no %s.%s property", component, property)
	}
	return field.Value, nil
}

func contractBound(component, property string, bound uint64) (int, error) {
	if bound > math.MaxInt32 {
		return 0, fmt.Errorf("the API contract bound of %s.%s is out of range", component, property)
	}
	return int(bound), nil
}
