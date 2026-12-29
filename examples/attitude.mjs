// Read the cached attitude, then follow updates from the same MAVLink sender.
const server = (process.argv[2] ?? "http://127.0.0.1:8088").replace(/\/$/, "");
const system = 1;
const component = 1;

const url = `${server}/v1/mavlink/vehicles/${system}/components/${component}/messages/ATTITUDE`;
const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
if (!response.ok && response.status !== 404) {
  throw new Error(`GET ${url} failed with HTTP ${response.status}`);
}

// Some versions return the text "None" with HTTP 200 for a missing message.
const body = await response.text();
if (response.status === 404 || body.trim() === "None") {
  console.log(`No cached ATTITUDE at ${url}. Waiting for live updates.`);
} else {
  const { message, status } = JSON.parse(body);
  console.log("Cached:", status.time.last_update, message);
}

const stream = new URL(`${server}/v1/ws/mavlink`);
stream.protocol = stream.protocol === "https:" ? "wss:" : "ws:";
stream.searchParams.set("filter", "^ATTITUDE$");
stream.searchParams.set("system_id", system);
stream.searchParams.set("component_id", component);

const socket = new WebSocket(stream);
socket.onmessage = ({ data }) => {
  const { message } = JSON.parse(data);
  console.log("Live:", message);
};
socket.onerror = () => {
  console.error("WebSocket connection failed");
  process.exitCode = 1;
};
socket.onclose = ({ code }) => {
  console.log("WebSocket closed with code", code);
  if (code !== 1000) process.exitCode = 1;
};
