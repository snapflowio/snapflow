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
import { ClaimLimits, DepositCaps, EscrowRoles, EscrowWindows, FeeTerms } from "../../src/types/EscrowTypes.sol";
import { DeterministicDeployer } from "./DeterministicDeployer.sol";

abstract contract EscrowDeployer is DeterministicDeployer {
    bytes11 internal constant ESCROW_SALT_LABEL = "escrow.v2";
    bytes11 internal constant ROUTER_SALT_LABEL = "router.v3";

    string private constant REGISTRY_DIRECTORY = "deployments/";
    string private constant REGISTRY_EXTENSION = ".json";
    string private constant PENDING_REGISTRY_EXTENSION = ".pending.json";
    string private constant ROUTER_REGISTRY_KEY = ".router";

    struct EscrowConfig {
        IERC20 token;
        EscrowRoles roles;
        EscrowWindows windows;
        FeeTerms fees;
        DepositCaps depositCaps;
        ClaimLimits claimLimits;
    }

    struct EscrowDeployment {
        SnapflowEscrow escrow;
        SnapflowDepositRouter router;
    }

    error EscrowMismatch(string field);

    function predictEscrow(address deployer) public pure returns (address) {
        return predictAddress(deployer, ESCROW_SALT_LABEL);
    }

    function predictRouter(address deployer) public pure returns (address) {
        return predictAddress(deployer, ROUTER_SALT_LABEL);
    }

    function _envWindows() internal view returns (EscrowWindows memory windows) {
        windows.withdrawalDelay = SafeCast.toUint64(vm.envUint("ESCROW_WITHDRAWAL_DELAY_SECONDS"));
        windows.claimWindow = SafeCast.toUint64(vm.envUint("ESCROW_CLAIM_WINDOW_SECONDS"));
        windows.signerThawPeriod = SafeCast.toUint64(vm.envUint("ESCROW_SIGNER_THAW_SECONDS"));
        windows.payoutChangeDelay = SafeCast.toUint64(vm.envUint("ESCROW_PAYOUT_CHANGE_DELAY_SECONDS"));
    }

    function _envDepositCaps() internal view returns (DepositCaps memory caps) {
        caps.total = SafeCast.toUint128(vm.envUint("ESCROW_DEPOSIT_CAP_TOTAL"));
        caps.perAccount = SafeCast.toUint128(vm.envUint("ESCROW_DEPOSIT_CAP_PER_ACCOUNT"));
    }

    function _envClaimLimits() internal view returns (ClaimLimits memory limits) {
        limits.globalHourly = SafeCast.toUint128(vm.envUint("ESCROW_CLAIM_LIMIT_GLOBAL_HOURLY"));
        limits.hostHourly = SafeCast.toUint128(vm.envUint("ESCROW_CLAIM_LIMIT_HOST_HOURLY"));
        limits.customerHourly = SafeCast.toUint128(vm.envUint("ESCROW_CLAIM_LIMIT_CUSTOMER_HOURLY"));
    }

    function _envFees(address receiver) internal view returns (FeeTerms memory fees) {
        fees.receiver = receiver;
        fees.markupBps = SafeCast.toUint16(vm.envUint("ESCROW_PLATFORM_MARKUP_BPS"));
    }

    function _deployEscrow(EscrowConfig memory config) internal returns (EscrowDeployment memory deployment) {
        bytes memory escrowInitCode = abi.encodePacked(
            type(SnapflowEscrow).creationCode,
            abi.encode(config.token, config.roles, config.windows, config.fees, config.depositCaps, config.claimLimits)
        );
        deployment.escrow = SnapflowEscrow(_deployCreate3(ESCROW_SALT_LABEL, escrowInitCode));
        deployment.router = _deployRouterContract(deployment.escrow);
        _assertEscrow(deployment, config);
        if (vm.isContext(VmSafe.ForgeContext.ScriptBroadcast)) _recordDeployment(deployment, config);
    }

    function _deployRouter(SnapflowEscrow escrow) internal returns (SnapflowDepositRouter router) {
        router = _deployRouterContract(escrow);
        _require(address(router.escrow()) == address(escrow), "router.escrow");
        _require(address(router.token()) == address(escrow.token()), "router.token");
        if (vm.isContext(VmSafe.ForgeContext.ScriptBroadcast)) {
            vm.writeJson(_routerRecord(router), _registryPath(REGISTRY_EXTENSION), ROUTER_REGISTRY_KEY);
        }
    }

    function _registeredEscrow() internal view returns (SnapflowEscrow escrow, address guardian) {
        string memory registry = vm.readFile(_registryPath(REGISTRY_EXTENSION));
        escrow = SnapflowEscrow(vm.parseJsonAddress(registry, ".escrow.address"));
        guardian = vm.parseJsonAddress(registry, ".escrow.constructorArgs.roles.guardian");
    }

    function _deployRouterContract(SnapflowEscrow escrow) private returns (SnapflowDepositRouter) {
        bytes memory routerInitCode = abi.encodePacked(type(SnapflowDepositRouter).creationCode, abi.encode(escrow));
        return SnapflowDepositRouter(_deployCreate3(ROUTER_SALT_LABEL, routerInitCode));
    }

    function _routerRecord(SnapflowDepositRouter router) private returns (string memory) {
        vm.serializeAddress("router", "address", address(router));
        return vm.serializeBytes32("router", "salt", deploymentSalt(msg.sender, ROUTER_SALT_LABEL));
    }

    function _registryPath(string memory extension) private view returns (string memory) {
        return string.concat(REGISTRY_DIRECTORY, vm.toString(block.chainid), extension);
    }

    function _recordDeployment(EscrowDeployment memory deployment, EscrowConfig memory config) private {
        vm.serializeAddress("roles", "admin", config.roles.admin);
        string memory roles = vm.serializeAddress("roles", "guardian", config.roles.guardian);

        vm.serializeUint("windows", "withdrawalDelay", config.windows.withdrawalDelay);
        vm.serializeUint("windows", "claimWindow", config.windows.claimWindow);
        vm.serializeUint("windows", "signerThawPeriod", config.windows.signerThawPeriod);
        string memory windows = vm.serializeUint("windows", "payoutChangeDelay", config.windows.payoutChangeDelay);

        vm.serializeAddress("fees", "receiver", config.fees.receiver);
        string memory fees = vm.serializeUint("fees", "markupBps", config.fees.markupBps);

        vm.serializeUint("depositCaps", "total", config.depositCaps.total);
        string memory depositCaps = vm.serializeUint("depositCaps", "perAccount", config.depositCaps.perAccount);

        vm.serializeUint("claimLimits", "globalHourly", config.claimLimits.globalHourly);
        vm.serializeUint("claimLimits", "hostHourly", config.claimLimits.hostHourly);
        string memory claimLimits = vm.serializeUint("claimLimits", "customerHourly", config.claimLimits.customerHourly);

        vm.serializeAddress("constructorArgs", "token", address(config.token));
        vm.serializeString("constructorArgs", "roles", roles);
        vm.serializeString("constructorArgs", "windows", windows);
        vm.serializeString("constructorArgs", "fees", fees);
        vm.serializeString("constructorArgs", "depositCaps", depositCaps);
        string memory constructorArgs = vm.serializeString("constructorArgs", "claimLimits", claimLimits);

        vm.serializeAddress("escrow", "address", address(deployment.escrow));
        vm.serializeAddress("escrow", "deployer", msg.sender);
        vm.serializeBytes32("escrow", "salt", deploymentSalt(msg.sender, ESCROW_SALT_LABEL));
        vm.serializeUint("escrow", "blockNumber", block.number);
        string memory escrow = vm.serializeString("escrow", "constructorArgs", constructorArgs);

        string memory router = _routerRecord(deployment.router);

        vm.serializeUint("registry", "chainId", block.chainid);
        vm.serializeAddress("registry", "createX", address(CREATEX));
        vm.serializeString("registry", "router", router);
        string memory registry = vm.serializeString("registry", "escrow", escrow);
        vm.writeJson(registry, _registryPath(PENDING_REGISTRY_EXTENSION));
    }

    function _assertEscrow(EscrowDeployment memory deployment, EscrowConfig memory config) private view {
        SnapflowEscrow escrow = deployment.escrow;
        _require(address(escrow.token()) == address(config.token), "token");
        _require(escrow.withdrawalDelay() == config.windows.withdrawalDelay, "withdrawalDelay");
        _require(escrow.claimWindow() == config.windows.claimWindow, "claimWindow");
        _require(escrow.signerThawPeriod() == config.windows.signerThawPeriod, "signerThawPeriod");
        _require(escrow.payoutChangeDelay() == config.windows.payoutChangeDelay, "payoutChangeDelay");
        _require(escrow.feeReceiver() == config.fees.receiver, "feeReceiver");
        _require(escrow.platformMarkupBps() == config.fees.markupBps, "platformMarkupBps");
        _require(escrow.depositCaps().total == config.depositCaps.total, "depositCaps.total");
        _require(escrow.depositCaps().perAccount == config.depositCaps.perAccount, "depositCaps.perAccount");
        _require(escrow.claimLimits().globalHourly == config.claimLimits.globalHourly, "claimLimits.globalHourly");
        _require(escrow.claimLimits().hostHourly == config.claimLimits.hostHourly, "claimLimits.hostHourly");
        _require(escrow.claimLimits().customerHourly == config.claimLimits.customerHourly, "claimLimits.customerHourly");
        _require(escrow.hasRole(escrow.DEFAULT_ADMIN_ROLE(), config.roles.admin), "DEFAULT_ADMIN_ROLE");
        _require(escrow.hasRole(escrow.PAUSER_ROLE(), config.roles.admin), "PAUSER_ROLE");
        _require(escrow.hasRole(escrow.CLAIMS_FREEZE_ROLE(), config.roles.admin), "CLAIMS_FREEZE_ROLE");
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
