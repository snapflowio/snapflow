// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
pragma solidity 0.8.38;

import { IERC20 } from "@openzeppelin-contracts/token/ERC20/IERC20.sol";
import { SafeCast } from "@openzeppelin-contracts/utils/math/SafeCast.sol";
import { VmSafe } from "forge-std/Vm.sol";
import { SnapflowDepositRouter } from "../../src/SnapflowDepositRouter.sol";
import { SnapflowEscrow } from "../../src/SnapflowEscrow.sol";
import { SnapflowSupplierPayouts } from "../../src/SnapflowSupplierPayouts.sol";
import { ClaimLimits, DepositCaps, EscrowRoles, EscrowWindows } from "../../src/types/EscrowTypes.sol";
import { PayoutsRoles, PayoutsWindows } from "../../src/types/PayoutsTypes.sol";
import { DeterministicDeployer } from "./DeterministicDeployer.sol";

abstract contract EscrowDeployer is DeterministicDeployer {
    string internal constant ESCROW_SALT_LABEL = "escrow.v3";
    string internal constant ROUTER_SALT_LABEL = "router.v5";
    string internal constant PAYOUTS_SALT_LABEL = "payouts.v1";

    string private constant REGISTRY_DIRECTORY = "deployments/";
    string private constant PENDING_REGISTRY_EXTENSION = ".pending.json";

    struct EscrowConfig {
        IERC20 token;
        EscrowRoles roles;
        EscrowWindows windows;
        DepositCaps depositCaps;
        ClaimLimits claimLimits;
    }

    struct PayoutsConfig {
        PayoutsRoles roles;
        PayoutsWindows windows;
        uint128 postingLimitDaily;
    }

    struct SettlementDeployment {
        SnapflowSupplierPayouts payouts;
        SnapflowEscrow escrow;
        SnapflowDepositRouter router;
    }

    error EscrowMismatch(string field);

    function predictEscrow(address deployer) public pure returns (address) {
        return predictAddress(deployer, _label(ESCROW_SALT_LABEL));
    }

    function predictRouter(address deployer) public pure returns (address) {
        return predictAddress(deployer, _label(ROUTER_SALT_LABEL));
    }

    function predictPayouts(address deployer) public pure returns (address) {
        return predictAddress(deployer, _label(PAYOUTS_SALT_LABEL));
    }

    function _envWindows() internal view returns (EscrowWindows memory windows) {
        windows.withdrawalDelay = SafeCast.toUint64(vm.envUint("ESCROW_WITHDRAWAL_DELAY_SECONDS"));
        windows.claimWindow = SafeCast.toUint64(vm.envUint("ESCROW_CLAIM_WINDOW_SECONDS"));
        windows.signerThawPeriod = SafeCast.toUint64(vm.envUint("ESCROW_SIGNER_THAW_SECONDS"));
    }

    function _envDepositCaps() internal view returns (DepositCaps memory caps) {
        caps.total = SafeCast.toUint128(vm.envUint("ESCROW_DEPOSIT_CAP_TOTAL"));
        caps.perAccount = SafeCast.toUint128(vm.envUint("ESCROW_DEPOSIT_CAP_PER_ACCOUNT"));
    }

    function _envClaimLimits() internal view returns (ClaimLimits memory limits) {
        limits.globalHourly = SafeCast.toUint128(vm.envUint("ESCROW_CLAIM_LIMIT_GLOBAL_HOURLY"));
        limits.customerHourly = SafeCast.toUint128(vm.envUint("ESCROW_CLAIM_LIMIT_CUSTOMER_HOURLY"));
    }

    function _envPayouts(address admin, address guardian) internal view returns (PayoutsConfig memory config) {
        config.roles = PayoutsRoles({
            admin: admin,
            treasury: vm.envAddress("PAYOUTS_TREASURY"),
            poster: vm.envAddress("PAYOUTS_POSTER"),
            guardian: guardian
        });
        config.windows.releaseDelay = SafeCast.toUint64(vm.envUint("PAYOUTS_RELEASE_DELAY_SECONDS"));
        config.windows.payoutChangeDelay = SafeCast.toUint64(vm.envUint("PAYOUTS_PAYOUT_CHANGE_DELAY_SECONDS"));
        config.postingLimitDaily = SafeCast.toUint128(vm.envUint("PAYOUTS_POSTING_LIMIT_DAILY"));
    }

    function _deploySettlement(
        EscrowConfig memory escrowConfig,
        PayoutsConfig memory payoutsConfig
    )
        internal
        returns (SettlementDeployment memory deployment)
    {
        deployment.payouts = SnapflowSupplierPayouts(
            _deployCreate3(
                _label(PAYOUTS_SALT_LABEL),
                abi.encodePacked(
                    type(SnapflowSupplierPayouts).creationCode,
                    abi.encode(
                        escrowConfig.token, payoutsConfig.roles, payoutsConfig.windows, payoutsConfig.postingLimitDaily
                    )
                )
            )
        );
        deployment.escrow = SnapflowEscrow(
            _deployCreate3(
                _label(ESCROW_SALT_LABEL),
                abi.encodePacked(
                    type(SnapflowEscrow).creationCode,
                    abi.encode(
                        escrowConfig.token,
                        escrowConfig.roles,
                        escrowConfig.windows,
                        address(deployment.payouts),
                        escrowConfig.depositCaps,
                        escrowConfig.claimLimits
                    )
                )
            )
        );
        deployment.router = SnapflowDepositRouter(
            _deployCreate3(
                _label(ROUTER_SALT_LABEL),
                abi.encodePacked(type(SnapflowDepositRouter).creationCode, abi.encode(deployment.escrow))
            )
        );
        _assertPayouts(deployment.payouts, escrowConfig.token, payoutsConfig);
        _assertEscrow(deployment, escrowConfig);
        if (vm.isContext(VmSafe.ForgeContext.ScriptBroadcast)) {
            _recordDeployment(deployment, escrowConfig, payoutsConfig);
        }
    }

    function _registryPath(string memory extension) private view returns (string memory) {
        return string.concat(REGISTRY_DIRECTORY, vm.toString(block.chainid), extension);
    }

    function _recordDeployment(
        SettlementDeployment memory deployment,
        EscrowConfig memory escrowConfig,
        PayoutsConfig memory payoutsConfig
    )
        private
    {
        string memory payouts = _payoutsRecord(deployment.payouts, escrowConfig.token, payoutsConfig);
        string memory escrow = _escrowRecord(deployment.escrow, escrowConfig, address(deployment.payouts));
        string memory router = _contractRecord("router", address(deployment.router), ROUTER_SALT_LABEL);

        vm.serializeUint("registry", "chainId", block.chainid);
        vm.serializeAddress("registry", "createX", address(CREATEX));
        vm.serializeString("registry", "supplierPayouts", payouts);
        vm.serializeString("registry", "router", router);
        string memory registry = vm.serializeString("registry", "escrow", escrow);
        vm.writeJson(registry, _registryPath(PENDING_REGISTRY_EXTENSION));
    }

    function _escrowRecord(
        SnapflowEscrow escrow,
        EscrowConfig memory config,
        address collector
    )
        private
        returns (string memory)
    {
        vm.serializeAddress("roles", "admin", config.roles.admin);
        string memory roles = vm.serializeAddress("roles", "guardian", config.roles.guardian);

        vm.serializeUint("windows", "withdrawalDelay", config.windows.withdrawalDelay);
        vm.serializeUint("windows", "claimWindow", config.windows.claimWindow);
        string memory windows = vm.serializeUint("windows", "signerThawPeriod", config.windows.signerThawPeriod);

        vm.serializeUint("depositCaps", "total", config.depositCaps.total);
        string memory depositCaps = vm.serializeUint("depositCaps", "perAccount", config.depositCaps.perAccount);

        vm.serializeUint("claimLimits", "globalHourly", config.claimLimits.globalHourly);
        string memory claimLimits = vm.serializeUint("claimLimits", "customerHourly", config.claimLimits.customerHourly);

        vm.serializeAddress("escrowArgs", "token", address(config.token));
        vm.serializeString("escrowArgs", "roles", roles);
        vm.serializeString("escrowArgs", "windows", windows);
        vm.serializeAddress("escrowArgs", "collector", collector);
        vm.serializeString("escrowArgs", "depositCaps", depositCaps);
        string memory constructorArgs = vm.serializeString("escrowArgs", "claimLimits", claimLimits);

        _contractRecord("escrow", address(escrow), ESCROW_SALT_LABEL);
        return vm.serializeString("escrow", "constructorArgs", constructorArgs);
    }

    function _payoutsRecord(
        SnapflowSupplierPayouts payouts,
        IERC20 token,
        PayoutsConfig memory config
    )
        private
        returns (string memory)
    {
        vm.serializeAddress("payoutsRoles", "admin", config.roles.admin);
        vm.serializeAddress("payoutsRoles", "treasury", config.roles.treasury);
        vm.serializeAddress("payoutsRoles", "poster", config.roles.poster);
        string memory roles = vm.serializeAddress("payoutsRoles", "guardian", config.roles.guardian);

        vm.serializeUint("payoutsWindows", "releaseDelay", config.windows.releaseDelay);
        string memory windows =
            vm.serializeUint("payoutsWindows", "payoutChangeDelay", config.windows.payoutChangeDelay);

        vm.serializeAddress("payoutsArgs", "token", address(token));
        vm.serializeString("payoutsArgs", "roles", roles);
        vm.serializeString("payoutsArgs", "windows", windows);
        string memory constructorArgs = vm.serializeUint("payoutsArgs", "postingLimitDaily", config.postingLimitDaily);

        _contractRecord("supplierPayouts", address(payouts), PAYOUTS_SALT_LABEL);
        return vm.serializeString("supplierPayouts", "constructorArgs", constructorArgs);
    }

    function _contractRecord(string memory key, address deployed, string memory label) private returns (string memory) {
        vm.serializeAddress(key, "address", deployed);
        vm.serializeAddress(key, "deployer", msg.sender);
        vm.serializeUint(key, "blockNumber", block.number);
        vm.serializeString(key, "saltLabel", label);
        vm.serializeBytes32(key, "codeHash", deployed.codehash);
        return vm.serializeBytes32(key, "salt", deploymentSalt(msg.sender, _label(label)));
    }

    function _label(string memory label) private pure returns (bytes11) {
        return bytes11(bytes(label));
    }

    function _assertPayouts(SnapflowSupplierPayouts payouts, IERC20 token, PayoutsConfig memory config) private view {
        _require(address(payouts.token()) == address(token), "payouts.token");
        _require(payouts.releaseDelay() == config.windows.releaseDelay, "payouts.releaseDelay");
        _require(payouts.payoutChangeDelay() == config.windows.payoutChangeDelay, "payouts.payoutChangeDelay");
        _require(payouts.treasury() == config.roles.treasury, "payouts.treasury");
        _require(payouts.postingLimit().daily == config.postingLimitDaily, "payouts.postingLimit");
        _require(payouts.outstanding() == 0, "payouts.outstanding");
        _require(payouts.hasRole(payouts.DEFAULT_ADMIN_ROLE(), config.roles.admin), "payouts DEFAULT_ADMIN_ROLE");
        _require(payouts.hasRole(payouts.GUARDIAN_ROLE(), config.roles.admin), "payouts admin GUARDIAN_ROLE");
        _require(payouts.hasRole(payouts.GUARDIAN_ROLE(), config.roles.guardian), "payouts GUARDIAN_ROLE");
        _require(payouts.hasRole(payouts.POSTER_ROLE(), config.roles.poster), "payouts POSTER_ROLE");
        _require(!payouts.hasRole(payouts.POSTER_ROLE(), config.roles.guardian), "payouts guardian POSTER_ROLE");
    }

    function _assertEscrow(SettlementDeployment memory deployment, EscrowConfig memory config) private view {
        SnapflowEscrow escrow = deployment.escrow;
        _require(address(escrow.token()) == address(config.token), "token");
        _require(escrow.collector() == address(deployment.payouts), "collector");
        _require(escrow.withdrawalDelay() == config.windows.withdrawalDelay, "withdrawalDelay");
        _require(escrow.claimWindow() == config.windows.claimWindow, "claimWindow");
        _require(escrow.signerThawPeriod() == config.windows.signerThawPeriod, "signerThawPeriod");
        _require(escrow.depositCaps().total == config.depositCaps.total, "depositCaps.total");
        _require(escrow.depositCaps().perAccount == config.depositCaps.perAccount, "depositCaps.perAccount");
        _require(escrow.claimLimits().globalHourly == config.claimLimits.globalHourly, "claimLimits.globalHourly");
        _require(escrow.claimLimits().customerHourly == config.claimLimits.customerHourly, "claimLimits.customerHourly");
        _require(escrow.hasRole(escrow.DEFAULT_ADMIN_ROLE(), config.roles.admin), "DEFAULT_ADMIN_ROLE");
        _require(escrow.hasRole(escrow.PAUSER_ROLE(), config.roles.admin), "PAUSER_ROLE");
        _require(escrow.hasRole(escrow.COMPLIANCE_ROLE(), config.roles.admin), "COMPLIANCE_ROLE");
        _require(escrow.hasRole(escrow.PAUSER_ROLE(), config.roles.guardian), "guardian PAUSER_ROLE");
        _require(address(deployment.router.escrow()) == address(escrow), "router.escrow");
        _require(address(deployment.router.token()) == address(config.token), "router.token");
        _require(deployment.router.isRelayer(config.roles.guardian), "router.isRelayer");
    }

    function _require(bool holds, string memory field) internal pure {
        if (!holds) revert EscrowMismatch(field);
    }
}
