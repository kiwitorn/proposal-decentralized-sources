// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

interface IENSRegistry {
    function setSubnodeRecord(
        bytes32 node,
        bytes32 label,
        address owner,
        address resolver,
        uint64 ttl
    ) external;
}

interface IENSResolver {
    function setContenthash(bytes32 node, bytes calldata hash) external;
}

/**
 * @title SourcesProposal — Tornado Cash Decentralized Source Code Hosting (sources.tornadocash.eth)
 * @notice Stateless proposal contract executed via delegatecall by Tornado Cash Governance.
 *         - Zero TORN expenditure.
 *         - Does NOT modify tornadocash.eth or unrelated legacy Proposal #30 subdomains.
 *         - Registers/updates sources.tornadocash.eth and 15 repository subdomains to IPFS CIDv1s,
 *           retaining 100% ownership under Tornado Cash Governance.
 */
contract SourcesProposal {
    address public constant GOVERNANCE = 0x5efda50f22d34F262c29268506C5Fa42cB56A1Ce;
    address public constant ENS_REGISTRY = 0x00000000000C2E074eC69A0dFb2997BA6C7d2e1e;
    address public constant ENS_RESOLVER = 0x4976fb03C32e5B8cfe2b6cCB31c09Ba78EBaBa41;

    // namehash("sources.tornadocash.eth")
    bytes32 public constant SOURCES_NODE = 0x4e5775b58e8aeaa32fc2b429c9485da9de5a1c6fead70b8704ce0f970a6f127d;

    function executeProposal() external {
        // sources.tornadocash.eth (bafybeido45p3y4ap2f6flvwcvksq2kwlle33uotayfsz5xlb2flkwt7bqa)
        IENSResolver(ENS_RESOLVER).setContenthash(SOURCES_NODE, hex"e301017012206ee75fbc700fd17c55d6c2aaa50d2acb5937ba3a60c1659edd61d156ab4fe180");

        // decentralized-sources.sources.tornadocash.eth (bafybeia2raao6yaq2xvbzng2oue5hksiz3jlch7lo47em7vsg6n3r4ppv4)
        _setSubdomain("decentralized-sources", hex"e301017012201a8800ef6010d5ea1cb4da7509d3aa48ced2b11feb773e467eb2379bb8f1efaf");
        // tornado-ipfs-ui.sources.tornadocash.eth (bafybeigphufovvinrykzjgjj6kqb764dbktm62yw5sonsh5uthzwz3jkvu)
        _setSubdomain("tornado-ipfs-ui", hex"e30101701220cf3d0aead50d8e15949929f2a01ffb830aa6cf6b16ec9cd91fb499f36ced2aad");
        // classic-ui.sources.tornadocash.eth (bafybeihjj5l42s24pflebaxiwnbkju7wqkifsfk74yqjj3byxolgrozv5m)
        _setSubdomain("classic-ui", hex"e30101701220e94f57cd4b5c79564082e8b342a4d3f6829059155fe62094ec38bb9668bb35eb");
        // tornado-cli.sources.tornadocash.eth (bafybeidha7m2ynaana45b32zdey4gftjbqhbnti2ckzwokmz5ufea2kbae)
        _setSubdomain("tornado-cli", hex"e301017012206707d9ac34006839d0ef591931c316690c0e16cd1a12b3672999ed0a40694101");
        // tornado-relayer.sources.tornadocash.eth (bafybeifif5gqdwdqtctfhdedzr34yvdglligkrt7bi2wa5xgqnqoelabr4)
        _setSubdomain("tornado-relayer", hex"e30101701220a82f4d01d87098a6538c83cc77cc54665ad065467f0a356076e68360e22c018f");
        // snarkjs.sources.tornadocash.eth (bafybeids2dpoxiio6giqrj6woh6ehmjv36zfb2is4s73epstyhtvid6mvi)
        _setSubdomain("snarkjs", hex"e3010170122072d0deeba10ef19108a7d671fc43b135dfb250e912e4bfb23e53c1e7540fccaa");
        // websnark.sources.tornadocash.eth (bafybeifrvldjyek4fam62dfw2jcvpihgwt4g34okwerzwe5pkmsgpemi7u)
        _setSubdomain("websnark", hex"e30101701220b1aac69c115c2819ed0cb6d24557a0e6b4f86df1cab1239b13af5324679188fd");
        // circomlib.sources.tornadocash.eth (bafybeif4wwlkwss7nmacmbztoyd257njxmxjahwphfr2i5gvy4qfkwt2py)
        _setSubdomain("circomlib", hex"e30101701220bcb596ab4a5f6b002607337607aefda9bb2e901ecf3963a474d5c720555a7a7e");
        // fixed-merkle-tree.sources.tornadocash.eth (bafybeibixlvjiq36mqfknyln4x4ucwc7tjshez6qhn7rosoca6u756q64m)
        _setSubdomain("fixed-merkle-tree", hex"e3010170122028baea94437e640aa6e16de5f941585f9a647267d03b7f1749c207a9fefa1ee3");
        // gas-price-oracle.sources.tornadocash.eth (bafybeicppose2jufkmvbzcldahqpexq57gzre2vieqbvibsty753zeq36y)
        _setSubdomain("gas-price-oracle", hex"e301017012204f7ba44d2685532a1c896301e0f25e1df9b3126aa82403540653c7fbbc921bf6");
        // tornado-config.sources.tornadocash.eth (bafybeiblktizh46cbtjpi6e56ilb47a6uhshzowtl6p237bhstbfyqmcau)
        _setSubdomain("tornado-config", hex"e301017012202b54d193f3c20cd2f4789df2161e7c1ea1e47cbad35f9fadfc2794c25c418205");
        // tornado-oracles.sources.tornadocash.eth (bafybeic4ejsykt3ctdvajobsycdtza63hv25fhhb47u7t4peskueo4vw7u)
        _setSubdomain("tornado-oracles", hex"e301017012205c2265854f6298ea04b832c0873c83db3d75d29ce1e7e9f9f1e492a84772b6fd");
        // tx-manager.sources.tornadocash.eth (bafybeidceaxs6cy4xu3zpqgo63ulrp5vp5gmiqpss5lttz6ouleoijprwm)
        _setSubdomain("tx-manager", hex"e3010170122062202f2f0b1cbd3797c0cef6e8b8bfb57f4cc441f2975739e7cea2c8e425f1b3");
        // tornado-trees.sources.tornadocash.eth (bafybeihmajwlpi4szifvu5kvzyu4wlhi36wjyokx6yb32qupogumg3udum)
        _setSubdomain("tornado-trees", hex"e30101701220ec026cb7a392ca0b5a7555ce29cb2ce8dfac9c3957f603bd428f71a8c36e83a3");
        // anonymity-mining.sources.tornadocash.eth (bafybeie44ywsovwbwkuzot5bzpsa7lhduis3wrqqf5nwhebzydjvghnp7u)
        _setSubdomain("anonymity-mining", hex"e301017012209ce62d2756c1b2a9974fa1cbe40face3a225bb46102f5b639039c0d3531daffd");
    }

    function _setSubdomain(string memory label, bytes memory contenthash) private {
        bytes32 labelhash = keccak256(bytes(label));
        bytes32 node = keccak256(abi.encodePacked(SOURCES_NODE, labelhash));
        IENSRegistry(ENS_REGISTRY).setSubnodeRecord(SOURCES_NODE, labelhash, GOVERNANCE, ENS_RESOLVER, 0);
        IENSResolver(ENS_RESOLVER).setContenthash(node, contenthash);
    }
}
