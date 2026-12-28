// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package routes

import (
	"errors"
	"fmt"
	"regexp"
	"regexp/syntax"
	"strings"

	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	maximumHTTPRedirects            = 32
	maximumHTTPRedirectRegexLength  = 1024
	maximumHTTPRedirectTargetLength = 2048
	maximumHTTPRedirectCost         = 2_000
	regexProgramOverhead            = 2
	regexCaptureInstructions        = 2
	regexRunesPerInstruction        = 64
	redirectGroupMarker             = "$"
)

type HTTPRedirect struct {
	Pattern     *regexp.Regexp
	Replacement string
	Permanent   bool
	Cost        int
}

func (redirect HTTPRedirect) Equal(other HTTPRedirect) bool {
	return redirect.Pattern.String() == other.Pattern.String() &&
		redirect.Replacement == other.Replacement &&
		redirect.Permanent == other.Permanent
}

func (redirect HTTPRedirect) Replace(value string, maximumMatches int) string {
	var replaced []byte
	copied := 0
	for _, match := range redirect.Pattern.FindAllStringSubmatchIndex(value, maximumMatches) {
		replaced = append(replaced, value[copied:match[0]]...)
		replaced = redirect.Pattern.ExpandString(replaced, redirect.Replacement, value, match)
		copied = match[1]
	}
	return string(append(replaced, value[copied:]...))
}

type redirectPattern struct {
	regex *regexp.Regexp
	cost  int
}

type redirectPatterns map[string]redirectPattern

func (patterns redirectPatterns) compile(value string) (redirectPattern, error) {
	if known, exists := patterns[value]; exists {
		return known, nil
	}
	parsed, err := syntax.Parse(value, syntax.Perl)
	if err != nil {
		return redirectPattern{}, fmt.Errorf("HTTP route redirect regex: %w", err)
	}
	cost := regexCost(parsed) + regexProgramOverhead
	if cost > maximumHTTPRedirectCost {
		return redirectPattern{}, errors.New("HTTP route redirect regex is too complex")
	}
	regex, err := regexp.Compile(value)
	if err != nil {
		return redirectPattern{}, fmt.Errorf("HTTP route redirect regex: %w", err)
	}
	pattern := redirectPattern{regex: regex, cost: cost}
	patterns[value] = pattern
	return pattern, nil
}

func regexCost(expression *syntax.Regexp) int {
	operands := 0
	for _, operand := range expression.Sub {
		operands += regexCost(operand)
	}
	switch expression.Op {
	case syntax.OpLiteral:
		return len(expression.Rune)
	case syntax.OpCharClass:
		return 1 + len(expression.Rune)/regexRunesPerInstruction
	case syntax.OpConcat:
		return operands
	case syntax.OpAlternate:
		return operands + len(expression.Sub) - 1
	case syntax.OpCapture:
		return operands + regexCaptureInstructions
	case syntax.OpRepeat:
		if expression.Max < 0 {
			return operands*max(expression.Min, 1) + 1
		}
		return operands*expression.Max + expression.Max - expression.Min
	default:
		return operands + 1
	}
}

func parseHTTPRedirects(
	values []apiclient.EdgeHttpRedirect,
	patterns redirectPatterns,
) ([]HTTPRedirect, []error, error) {
	if len(values) > maximumHTTPRedirects {
		return nil, nil, fmt.Errorf("HTTP route may have at most %d redirects", maximumHTTPRedirects)
	}
	redirects := make([]HTTPRedirect, 0, len(values))
	var rejected []error
	totalCost := 0
	for _, value := range values {
		redirect, err := parseHTTPRedirect(value, patterns)
		if err != nil {
			rejected = append(rejected, err)
			continue
		}
		if totalCost+redirect.Cost > maximumHTTPRedirectCost {
			rejected = append(rejected, errors.New("HTTP route redirects are too complex together"))
			continue
		}
		totalCost += redirect.Cost
		redirects = append(redirects, redirect)
	}
	return redirects, rejected, nil
}

func parseHTTPRedirect(value apiclient.EdgeHttpRedirect, patterns redirectPatterns) (HTTPRedirect, error) {
	if value.Regex == "" || len(value.Regex) > maximumHTTPRedirectRegexLength {
		return HTTPRedirect{}, errors.New("HTTP route redirect regex is invalid")
	}
	if value.Replacement == "" || len(value.Replacement) > maximumHTTPRedirectTargetLength {
		return HTTPRedirect{}, errors.New("HTTP route redirect target is invalid")
	}
	pattern, err := patterns.compile(value.Regex)
	if err != nil {
		return HTTPRedirect{}, err
	}
	return HTTPRedirect{
		Pattern:     pattern.regex,
		Replacement: value.Replacement,
		Permanent:   value.Permanent,
		Cost:        pattern.cost + strings.Count(value.Replacement, redirectGroupMarker),
	}, nil
}
