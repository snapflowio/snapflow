// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package workload

import (
	"errors"
	"fmt"
	"net/url"
	"slices"

	validatepb "buf.build/gen/go/bufbuild/protovalidate/protocolbuffers/go/buf/validate"
	"buf.build/go/protovalidate"
	machinev1alpha1 "github.com/snapflowio/snapflow/libs/machine-proto/gen/go/machine/v1alpha1"
	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/reflect/protoreflect"
)

func urlSchemes() []string {
	return []string{"http", "https"}
}

func validate(message proto.Message) error {
	return errors.Join(
		protovalidate.Validate(message),
		validateHTTPURLs(message.ProtoReflect()),
		validateDigests(message),
	)
}

func validateHTTPURLs(message protoreflect.Message) error {
	var errs []error
	message.Range(func(field protoreflect.FieldDescriptor, value protoreflect.Value) bool {
		switch {
		case field.IsMap():
			if field.MapValue().Message() != nil {
				value.Map().Range(func(_ protoreflect.MapKey, entry protoreflect.Value) bool {
					errs = append(errs, validateHTTPURLs(entry.Message()))
					return true
				})
			}
		case field.IsList():
			if field.Message() != nil {
				list := value.List()
				for index := range list.Len() {
					errs = append(errs, validateHTTPURLs(list.Get(index).Message()))
				}
			}
		case field.Message() != nil:
			errs = append(errs, validateHTTPURLs(value.Message()))
		case httpURLField(field):
			errs = append(errs, urlField(string(field.FullName()), value.String()))
		}
		return true
	})
	return errors.Join(errs...)
}

func httpURLField(field protoreflect.FieldDescriptor) bool {
	rules, ok := proto.GetExtension(field.Options(), validatepb.E_Field).(*validatepb.FieldRules)
	if !ok {
		return false
	}
	enabled, ok := proto.GetExtension(rules.GetString(), machinev1alpha1.E_HttpUrl).(bool)
	return ok && enabled
}

func urlField(field, value string) error {
	parsed, err := url.ParseRequestURI(value)
	if err != nil {
		return fmt.Errorf("%s must be a URL: %w", field, err)
	}
	if !slices.Contains(urlSchemes(), parsed.Scheme) || parsed.Host == "" {
		return fmt.Errorf("%s must be an absolute http or https URL", field)
	}
	return nil
}
