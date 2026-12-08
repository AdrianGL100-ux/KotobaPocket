// Sets (or removes) the password that guards the web app.
//   npm run password            -> asks for a new password
//   npm run password -- --off   -> removes the password
// Only a PBKDF2 hash goes into src/gate.json; the password itself is never stored.
import { pbkdf2Sync, randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createInterface } from "node:readline";

const OUT = new URL("../src/gate.json", import.meta.url);
const ITERATIONS = 310000;

if (process.argv.includes("--off")) {
  writeFileSync(OUT, JSON.stringify({ enabled: false }, null, 2) + "\n");
  console.log("Contraseña quitada. Haz commit y push de src/gate.json para publicarlo.");
  process.exit(0);
}

function ask(question) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    // Hide what is typed.
    rl._writeToOutput = (s) => {
      if (s.includes(question)) rl.output.write(s);
      else rl.output.write("*");
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
  });
}

const pass = await ask("Nueva contraseña (mínimo 8 caracteres): ");
if (pass.length < 8) {
  console.error("Demasiado corta: usa al menos 8 caracteres.");
  process.exit(1);
}
const again = await ask("Repítela: ");
if (again !== pass) {
  console.error("No coinciden. No se ha cambiado nada.");
  process.exit(1);
}

const salt = randomBytes(16);
const hash = pbkdf2Sync(pass.normalize("NFC"), salt, ITERATIONS, 32, "sha256");
writeFileSync(
  OUT,
  JSON.stringify({ enabled: true, salt: salt.toString("base64"), iterations: ITERATIONS, hash: hash.toString("base64") }, null, 2) + "\n",
);
console.log("Contraseña guardada en src/gate.json (solo la huella). Haz commit y push para publicarla.");
