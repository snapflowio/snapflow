// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package text

import "strings"

const (
	tierReasonNotPublic = "listing_not_public"
	tierReasonSeparator = "_"
)

func tierReason(code string) string {
	reasons := map[string]string{
		"payout_wallet_required":    "no payout wallet",
		"benchmark_missing":         "no passed benchmark",
		"benchmark_expired":         "the benchmark expired",
		"inventory_changed":         "the hardware changed since the benchmark",
		"fingerprint_conflict":      "another machine reports the same hardware",
		"hardware_unidentified":     "the hardware has no readable identity",
		"network_below_minimum":     "the internet connection is below the minimum",
		"disk_below_minimum":        "the disk is below the minimum",
		"network_below_verified":    "the internet connection is below the Verified speed",
		"restricted":                "Snapflow restricted this machine",
		"isolation_probe_failed":    "the isolation check failed",
		"listed_days_below_minimum": "not listed for enough days",
		"uptime_below_minimum":      "the uptime is below the minimum",
		"spot_checks_below_minimum": "too few passed spot checks",
		"spot_check_failed":         "a spot check failed",
		"datacenter_not_approved":   "no approved datacenter",
		"admin_tier_cap":            "Snapflow capped the tier of this machine",
	}
	if reason, known := reasons[code]; known {
		return reason
	}
	return strings.ReplaceAll(code, tierReasonSeparator, " ")
}

func TierReasons(codes []string) []string {
	reasons := make([]string, 0, len(codes))
	for _, code := range codes {
		if code != tierReasonNotPublic {
			reasons = append(reasons, tierReason(code))
		}
	}
	return reasons
}
