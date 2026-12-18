const express = require("express");
const cors = require("cors");
const dgram = require("dgram");

const app = express();
app.use(cors());
app.use(express.json());

const HOST = "5.57.34.20";
const PORT = 7788;

function rconSend(password, command) {
  return new Promise((resolve, reject) => {
    const sock = dgram.createSocket("udp4");
    const buf = Buffer.alloc(4 + 4 + password.length + 1 + command.length + 1);
    let o = 0;
    buf.writeUInt32LE(0xAAAAAAAA, o); o += 4;
    buf.writeUInt32LE(0x69696969, o); o += 4;
    buf.write(password, o, "ascii"); o += password.length + 1;
    buf.write(command, o, "ascii"); o += command.length + 1;

    sock.send(buf, PORT, HOST, err => { if (err) reject(err); });
    sock.on("message", msg => {
      const resp = msg.slice(12, msg.length - 2).toString("ascii");
      sock.close();
      resolve(resp);
    });
    setTimeout(() => { sock.close(); reject(new Error("timeout")); }, 4000);
  });
}

app.get("/", (req, res) => res.send("SA-MP Bridge is running ✅"));

app.post("/rcon", async (req, res) => {
  try {
    const { password, command } = req.body;
    if (!password || !command) return res.status(400).json({ error: "password/command required" });
    const response = await rconSend(password, command);
    res.json({ ok: true, response });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.post("/players", async (req, res) => {
  try {
    const { password } = req.body;
    const response = await rconSend(password, "players");
    const lines = response.split("\n").slice(1).filter(Boolean);
    const players = lines.map(l => {
      const m = l.match(/^(\d+)\s+(\S+)\s+(\d+)/);
      return m ? { id: m[1], name: m[2], ping: m[3] } : null;
    }).filter(Boolean);
    res.json({ ok: true, players });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log("Bridge on port " + port));
