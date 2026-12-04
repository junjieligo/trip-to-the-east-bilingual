// Each line is recorded in the resident's own cast voice. The filenames of
// new performances change so a returning visitor hears the displayed words.
export const ROOM_WELCOMES = Object.freeze({
  hotpot: { role: "xiaohe", zh: "欢迎光临！", en: "Welcome!", clip: "room-welcome-hotpot" },
  cafe: { role: "grandma", zh: "年轻人，喝点什么？", en: "What would you like to drink, young traveller?", clip: "room-welcome-cafe-tea-question" },
  market: { role: "lee", zh: "山城重庆欢迎你！", en: "Welcome to Chongqing, the Mountain City!", clip: "room-welcome-market-mountain-city" },
  gate: { role: "alan", zh: "朋友你好！我们去哪里？", en: "Hello, friend! Where shall we go?", clip: "room-welcome-gate-destination" },
  culture: { role: "grandma", zh: "天黑了，进来坐坐吧。", en: "It’s dark. Come in and have a seat.", clip: "room-welcome-culture-evening" },
});

export const ROOM_WELCOME_RECORDINGS = Object.fromEntries(
  Object.values(ROOM_WELCOMES).map(line => [
    `${line.role}|${line.zh}`,
    { normal: `./audio/voice/${line.clip}.wav` },
  ]),
);
