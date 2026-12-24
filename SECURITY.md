# Security policy

## Report privately

Use GitHub's **Report a vulnerability** option in the Security tab when available. If it is unavailable, ask a maintainer for a private reporting channel without disclosing the issue publicly. Include the SDK version or commit, affected module, impact and a minimal local reproduction with synthetic values. Do not test other people's deployments.

The project focuses fixes on the current main branch and the latest published version. Earlier 0.x versions may require an upgrade.

## Boundaries

- Treat all browser configuration and generated assets as public. Keep signing material, database bindings, personal API keys and session secrets on your server. If a credential is exposed, revoke or rotate it.
- The host authenticates players, authorizes seats on reads and writes, redacts room views and validates moves. A guest ID, room code or Origin header alone establishes no identity. See [room integration](docs/rooms.md).
- Render player messages as untrusted text. Limit submissions and room actions at the edge. Use fixed feedback contexts and exclude player data from metrics.
- Serve installation assets from a trusted origin. Check the worker scope before deployment. Keep authentication responses and player state out of caches.
- Review the source diff and final archive. Source and package checks are heuristic. They cannot prove that all sensitive data has been removed.
