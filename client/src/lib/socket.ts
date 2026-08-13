import { io, type Socket } from "socket.io-client";

// Same trick as queryClient.ts: deploy_website replaces this placeholder with
// the proxy path segment (e.g. "port/5000", no leading/trailing slash) at
// deploy time. Locally it stays as the literal string, so PROXY_SEGMENT is "".
const RAW = "__PORT_5000__";
const PROXY_SEGMENT = RAW.startsWith("__") ? "" : RAW;

// socket.io-client concatenates `location.host` + `path` verbatim — unlike
// fetch(), it does NOT resolve the path relative to the page's own directory.
// So a bare "port/5000/socket.io/" (no leading slash) collapses into
// "hostport/5000/socket.io/", which fails to resolve. We build the path
// ourselves from the page's own directory (same base fetch() relies on) so it
// always starts with "/" and lines up with the proxy's expected prefix.
function buildSocketPath(): string {
  const baseDir = window.location.pathname.replace(/[^/]*$/, ""); // strip trailing filename, keep trailing "/"
  const segment = PROXY_SEGMENT ? `${PROXY_SEGMENT}/` : "";
  return `${baseDir}${segment}socket.io/`.replace(/\/{2,}/g, "/");
}

let socket: Socket | null = null;

/** Lazily creates a single shared socket.io connection for the whole app. */
export function getSocket(): Socket {
  if (socket) return socket;
  socket = io({
    path: buildSocketPath(),
    transports: ["websocket", "polling"],
    autoConnect: true,
    reconnection: true,
    reconnectionDelay: 500,
    reconnectionDelayMax: 3000,
  });
  return socket;
}
