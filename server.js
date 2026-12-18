const express = require("express");
const cors = require("cors");
const dgram = require("dgram");

const app = express();
app.use(cors());
app.use(express.json());

const HOST = "5.57.34.20";
const PORT = 7788;

function queryServer() {
  return new Promise((resolve, reject) => {
    const sock = dgram.createSocket("udp4");
    // پکت استاندارد SA-MP Query: 'SAMP' + IP + Port + 'i'
    const ipParts = HOST.split(".").map(Number);
    const buf = Buffer.alloc(11);
    buf.write("SAMP", 0, "ascii");
    buf[4] = ipParts[0];
    buf[5] = ipParts[1];
    buf[6] = ipParts[2];
    buf[7] = ipParts[3];
    buf.writeUInt16LE(PORT, 8);
    buf[10] = 0x69; // 'i' = info packet

    sock.on("error", (e) => { sock.close(); reject(e); });
    sock.on("message", (msg) => {
      sock.close();
      try {
        let o = 11; // skip header
        const readStr = () => {
          const end = msg.indexOf(0, o);
          const s = msg.slice(o, end).toString("utf8");
          o = end + 1;
          return s;
        };
        const passworded = msg[o++];
        const players = msg.readUInt16LE(o); o += 2;
        const maxPlayers = msg.readUInt16LE(o); o += 2;
        const hostname = readStr();
        const gamemode = readStr();
        const language = readStr();
        resolve({
          online: true,
          hostname,
          gamemode,
          language,
          players,
          maxPlayers,
          passworded: !!passworded
        });
      } catch (err) {
        reject(new Error("Parse error"));
      }
    });

    sock.send(buf, PORT, HOST, (err) => { if (err) reject(err); });
    setTimeout(() => { sock.close(); reject(new Error("Timeout")); }, 5000);
  });
}

function queryPlayers() {
  return new Promise((resolve, reject) => {
    const sock = dgram.createSocket("udp4");
    const ipParts = HOST.split(".").map(Number);
    const buf = Buffer.alloc(11);
    buf.write("SAMP", 0, "ascii");
    buf[4] = ipParts[0]; buf[5] = ipParts[1];
    buf[6] = ipParts[2]; buf[7] = ipParts[3];
    buf.writeUInt16LE(PORT, 8);
    buf[10] = 0x64; // 'd' = detailed players packet

    sock.on("error", (e) => { sock.close(); reject(e); });
    sock.on("message", (msg) => {
      sock.close();
      try {
        let o = 11;
        const count = msg.readUInt16LE(o); o += 2;
        const players = [];
        for (let i = 0; i < count; i++) {
          const id = msg[o++];
          const nameEnd = msg.indexOf(0, o);
          const name = msg.slice(o, nameEnd).toString("utf8");
          o = nameEnd + 1;
          const score = msg.readInt32LE(o); o += 4;
          const ping = msg.readUInt32LE(o); o += 4;
          players.push({ id, name, score, ping });
        }
        resolve(players);
      } catch (err) {
        reject(new Error("Parse error"));
      }
    });

    sock.send(buf, PORT, HOST, (err) => { if (err) reject(err); });
    setTimeout(() => { sock.close(); reject(new Error("Timeout")); }, 5000);
  });
}

app.get("/", (req, res) => res.send("SA-MP Query Bridge is running ✅"));

app.get("/status", async (req, res) => {
  try {
    const info = await queryServer();
    res.json({ ok: true, info });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.get("/players", async (req, res) => {
  try {
    const players = await queryPlayers();
    res.json({ ok: true, players });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log("Query Bridge on port " + port));
