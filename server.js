const express = require("express");
const cors = require("cors");
const dgram = require("dgram");

const app = express();
app.use(cors());
app.use(express.json());

const HOST = "5.57.34.20";
const PORT = 7788;

function extractStrings(buf, minLen = 3) {
  const strings = [];
  let current = "";
  for (let i = 0; i < buf.length; i++) {
    const c = buf[i];
    if (c >= 32 && c <= 126) {
      current += String.fromCharCode(c);
    } else {
      if (current.length >= minLen) strings.push(current);
      current = "";
    }
  }
  if (current.length >= minLen) strings.push(current);
  return strings;
}

function queryServer() {
  return new Promise((resolve, reject) => {
    const sock = dgram.createSocket("udp4");
    const ipParts = HOST.split(".").map(Number);
    const buf = Buffer.alloc(11);
    buf.write("SAMP", 0, "ascii");
    buf[4] = ipParts[0]; buf[5] = ipParts[1];
    buf[6] = ipParts[2]; buf[7] = ipParts[3];
    buf.writeUInt16LE(PORT, 8);
    buf[10] = 0x69;

    sock.on("error", (e) => { sock.close(); reject(e); });
    sock.on("message", (msg) => {
      sock.close();
      try {
        const strings = extractStrings(msg);
        // پیدا کردن تعداد بازیکنان: بایت‌های 12-13 و 14-15 معمولاً
        let players = 0, maxPlayers = 0, passworded = false;
        // تلاش برای خواندن از آفست استاندارد 12
        for (let off = 11; off <= 16; off++) {
          if (off + 5 < msg.length) {
            const p = msg.readUInt16LE(off + 1);
            const mp = msg.readUInt16LE(off + 3);
            if (mp > 0 && mp < 1000 && p <= mp) {
              passworded = !!msg[off];
              players = p;
              maxPlayers = mp;
              break;
            }
          }
        }
        resolve({
          online: true,
          hostname: strings[0] || "?",
          gamemode: strings[1] || "?",
          language: strings[2] || "?",
          players, maxPlayers, passworded,
          allStrings: strings,
          rawLength: msg.length,
          hexStart: msg.slice(0, 40).toString("hex")
        });
      } catch (err) {
        reject(new Error("Parse error: " + err.message));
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
    buf[10] = 0x64;

    sock.on("error", (e) => { sock.close(); reject(e); });
    sock.on("message", (msg) => {
      sock.close();
      try {
        // پیدا کردن تعداد بازیکنان از انتهای هدر
        let o = 11;
        // اگر opcode 0x64 بود
        if (msg[o] === 0x64) o++;
        const count = msg.readUInt16LE(o); o += 2;
        const players = [];
        for (let i = 0; i < count; i++) {
          if (o >= msg.length) break;
          const id = msg[o++];
          const nameEnd = msg.indexOf(0, o);
          if (nameEnd === -1) break;
          const name = msg.slice(o, nameEnd).toString("utf8");
          o = nameEnd + 1;
          if (o + 8 > msg.length) break;
          const score = msg.readInt32LE(o); o += 4;
          const ping = msg.readUInt32LE(o); o += 4;
          players.push({ id, name, score, ping });
        }
        resolve(players);
      } catch (err) {
        reject(new Error("Parse error: " + err.message));
      }
    });

    sock.send(buf, PORT, HOST, (err) => { if (err) reject(err); });
    setTimeout(() => { sock.close(); reject(new Error("Timeout")); }, 5000);
  });
}

app.get("/", (req, res) => res.send("SA-MP Query Bridge v2 ✅"));
app.get("/status", async (req, res) => {
  try { res.json({ ok: true, info: await queryServer() }); }
  catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});
app.get("/players", async (req, res) => {
  try { res.json({ ok: true, players: await queryPlayers() }); }
  catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log("Query Bridge v2 on port " + port));
