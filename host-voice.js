import { spawn, spawnSync } from "node:child_process";
import { announcementText } from "./src/announcement.js";

// Browser speech may be blocked until a user gesture. On Windows, local
// displays can use the queue host's default speakers instead.
const voiceCheck = `try { Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; try { if (@($s.GetInstalledVoices() | Where-Object { $_.Enabled }).Count -eq 0) { exit 1 } } finally { $s.Dispose() }; exit 0 } catch { exit 1 }`;
const voiceScript = `$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
  $s.SetOutputToDefaultAudioDevice()
  $male = $s.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Gender -eq 'Male' -and $_.VoiceInfo.Culture.Name -like 'en-*' } | Select-Object -First 1
  if ($male) { $s.SelectVoice($male.VoiceInfo.Name) }
  $phrase = [Console]::In.ReadToEnd()
  if ($male) { $s.Speak($phrase) } else {
    $escaped = [System.Security.SecurityElement]::Escape($phrase)
    $s.SpeakSsml('<speak version="1.0" xml:lang="en-US"><prosody pitch="-20%">' + $escaped + '</prosody></speak>')
  }
} finally { $s.Dispose() }`;

export function createHostVoice() {
  let available = false;
  if (process.platform === "win32" && process.env.QUEUE_HOST_VOICE !== "0") {
    const check = spawnSync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", voiceCheck],
      { windowsHide: true, timeout: 10000, stdio: "ignore" },
    );
    available = check.status === 0;
  }
  const messages = [];
  let speaking = false;
  function next() {
    if (speaking || !available || !messages.length) return;
    speaking = true;
    const phrase = messages.shift();
    let processExited = false;
    function done(error) {
      if (processExited) return;
      processExited = true;
      speaking = false;
      if (error) {
        available = false;
        messages.length = 0;
        console.error("Host voice unavailable:", error);
      } else next();
    }
    const child = spawn(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", voiceScript],
      { windowsHide: true, stdio: ["pipe", "ignore", "pipe"] },
    );
    let errors = "";
    child.stderr.on("data", (chunk) => {
      errors += chunk.toString();
    });
    child.on("error", (error) => done(error.message));
    child.on("close", (code) =>
      done(code === 0 ? null : errors.trim() || `exit ${code}`),
    );
    child.stdin.on("error", () => {});
    child.stdin.end(phrase, "utf8");
  }
  return {
    get available() {
      return available;
    },
    announce(ticket) {
      const phrase = announcementText(ticket);
      if (available && phrase) {
        messages.push(phrase);
        next();
      }
    },
  };
}
