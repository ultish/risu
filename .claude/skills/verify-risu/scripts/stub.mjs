import http from "node:http";
import fs from "node:fs";
const log = process.argv[2];
const s = http.createServer((req, res) => {
  fs.appendFileSync(log, req.url + "\n");
  if (req.url === "/slow") return;
  res.setHeader("content-type", "application/json");
  res.end('{"ok":true}');
});
s.listen(0, "127.0.0.1", () => console.log(s.address().port));
