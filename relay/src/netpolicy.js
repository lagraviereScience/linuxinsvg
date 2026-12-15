// Destination policy: the relay only connects to public IPv4 unicast
// addresses on allowed ports. Hostnames are resolved here and the vetted
// address is used for the connection, so DNS rebinding cannot redirect a
// stream to a private address after the check.
import { BlockList, isIPv4, isIP } from "node:net";
import { lookup } from "node:dns/promises";

// IANA special-purpose IPv4 ranges (RFC 6890 and successors) plus the
// private and shared address spaces.
const NON_PUBLIC_V4 = [
  "0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8",
  "169.254.0.0/16", "172.16.0.0/12", "192.0.0.0/24", "192.0.2.0/24",
  "192.31.196.0/24", "192.52.193.0/24", "192.88.99.0/24", "192.168.0.0/16",
  "192.175.48.0/24", "198.18.0.0/15", "198.51.100.0/24", "203.0.113.0/24",
  "224.0.0.0/4", "240.0.0.0/4",
];

export function createPolicy({ allowedPorts, blockedCidrs = [], selfHostnames = [] }, resolver = lookup) {
  const blocked = new BlockList();
  for (const cidr of [...NON_PUBLIC_V4, ...blockedCidrs]) {
    const [addr, bits = "32"] = cidr.split("/");
    if (!isIPv4(addr)) throw new Error(`Only IPv4 CIDRs are supported: ${cidr}`);
    blocked.addSubnet(addr, Number(bits), "ipv4");
  }
  const ports = new Set(allowedPorts);
  // Current addresses of this deployment's own host names: connecting to
  // them would loop back into the reverse proxy from inside the network.
  let selfAddresses = new Set();
  async function refreshSelf() {
    const next = new Set();
    for (const name of selfHostnames) {
      try {
        for (const a of await resolver(name, { all: true, family: 4 })) next.add(a.address);
      } catch { /* keep going: a failed lookup must not unblock anything */ }
    }
    if (next.size || !selfHostnames.length) selfAddresses = next;
  }
  let timer = null;
  if (selfHostnames.length) {
    refreshSelf();
    timer = setInterval(refreshSelf, 5 * 60000);
    timer.unref();
  }

  const isPublicV4 = ip => isIPv4(ip) && !blocked.check(ip, "ipv4") && !selfAddresses.has(ip);

  return {
    isPublicV4,
    refreshSelf,
    selfAddresses: () => [...selfAddresses],
    close: () => timer && clearInterval(timer),
    portAllowed: port => ports.has(port),
    // Returns a vetted IPv4 address or throws an Error with a `reason`.
    async resolve(host) {
      if (typeof host !== "string" || host.length === 0 || host.length > 253) {
        throw Object.assign(new Error("invalid host"), { reason: "invalid" });
      }
      let addrs;
      if (isIP(host)) {
        addrs = [host];
      } else {
        try {
          addrs = (await resolver(host, { all: true, family: 4 })).map(a => a.address);
        } catch {
          throw Object.assign(new Error("resolution failed"), { reason: "unreachable" });
        }
      }
      if (addrs.length === 0 || !addrs.every(isPublicV4)) {
        throw Object.assign(new Error("destination not allowed"), { reason: "blocked" });
      }
      return addrs[0];
    },
  };
}
