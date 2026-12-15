const maleVoiceNames =
  /\b(?:male|david|mark|guy|ryan|james|daniel|george|christopher|brian|eric|roger|steffan)\b/i;

export function selectVoice(voices) {
  const english = voices.filter((voice) =>
    voice.lang?.toLowerCase().startsWith("en"),
  );
  const male = english.filter((voice) => maleVoiceNames.test(voice.name || ""));
  const preferred =
    male.find((voice) => voice.lang.toLowerCase() === "en-ph") ||
    male.find((voice) => voice.lang.toLowerCase() === "en-us") ||
    male[0];
  return {
    voice: preferred || english[0] || null,
    maleVoiceFound: Boolean(preferred),
  };
}
