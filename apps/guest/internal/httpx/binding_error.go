// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package httpx

import (
	"encoding/json"
	"errors"
	"fmt"
	"reflect"
	"strings"

	"github.com/go-playground/validator/v10"
)

const fieldProblemSeparator = "; "

func describeBindingError(err error) error {
	var invalid validator.ValidationErrors
	if errors.As(err, &invalid) {
		problems := make([]string, 0, len(invalid))
		for _, field := range invalid {
			problems = append(problems, fieldProblem(field))
		}
		return errors.New(strings.Join(problems, fieldProblemSeparator))
	}
	var wrongType *json.UnmarshalTypeError
	if errors.As(err, &wrongType) && wrongType.Field != "" {
		return fmt.Errorf("%s must be %s, not %s", wrongType.Field, expectedValue(wrongType.Type), wrongType.Value)
	}
	var syntax *json.SyntaxError
	if errors.As(err, &syntax) {
		return fmt.Errorf("the body is not valid JSON: %w", syntax)
	}
	return err
}

func fieldProblem(field validator.FieldError) string {
	switch field.Tag() {
	case "required":
		return field.Field() + " is required"
	case "min", "gte":
		return fmt.Sprintf("%s must be at least %s", field.Field(), field.Param())
	case "max", "lte":
		return fmt.Sprintf("%s must be at most %s", field.Field(), field.Param())
	case "oneof":
		return fmt.Sprintf("%s must be one of: %s", field.Field(), strings.Join(strings.Fields(field.Param()), ", "))
	default:
		return field.Field() + " is not valid"
	}
}

func expectedValue(expected reflect.Type) string {
	switch expected.Kind() {
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		return fmt.Sprintf("a whole number from 0 to %d", uint64(1)<<expected.Bits()-1)
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		return "a whole number"
	case reflect.Float32, reflect.Float64:
		return "a number"
	case reflect.Bool:
		return "true or false"
	case reflect.String:
		return "text"
	case reflect.Slice, reflect.Array:
		return "a list"
	default:
		return "an object"
	}
}
