# Security policy

## Reporting a vulnerability

Please do **not** report a security problem in a public issue, pull request or
forum post.

Report it privately through GitHub instead: open the **Security** tab of this
repository, then **Report a vulnerability**.

No such button? Private reporting is not enabled yet: open an issue that only
asks the maintainers for a private contact, without any detail of the problem,
and send the report there.

Include, when you can:

- the version of the integration and of Gladys;
- what an attacker can do, and the steps to reproduce it;
- the log lines that help (remove tokens, passwords and addresses first).

The fix ships as a new version of the integration, and the advisory is
published once users can update.

## Supported versions

Only the latest release receives security fixes: update the integration from
Gladys before reporting a problem.

## Scope

In scope: the code of this repository and the Docker image it publishes.

The integration stores nothing under `/data` and handles no secret: the local
HTTP API of an HDHomeRun has no authentication, and the `DeviceAuth` token a
box returns is never kept nor logged. It only talks to the boxes on the local
network (HTTP, port 80) and asks the Gladys core to broadcast the HDHomeRun
discovery request (UDP 65001). A channel scan stops the TV: the actions start
one only when the configuration allows it.

Out of scope: Gladys Assistant itself (see its
[security policy](https://github.com/GladysAssistant/Gladys/security/policy)),
and the HDHomeRun boxes and the SiliconDust services.
