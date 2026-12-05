// =====================================================================
//  FRIENDS YOU CAN CHAT TO (the user's idea, 2026-12-04)
//    ISHOYA — a light-blue penguin (the user's character). He just hangs out: you can't hit him, he isn't evil.
//    NOODLE — a friendly snake (the user asked for a snake friend; name and look are Claude's placeholder).
//  Walk up to one and press T (or tap TALK) to open the chat window. Type anything; they answer.
//  The answers come from the small offline "chat brain" below: free, works with no internet, sends nothing anywhere.
//  (A real-AI brain could be plugged into friendReply() later if the user decides to.)
//  Loaded BEFORE game.js; everything here is only called once the game is running.
// =====================================================================
const FRIENDS = {
  ishoya: {
    name: 'ISHOYA', col: '#8fd8ff', w: 40, h: 56,
    hello: ["Hi hi! I'm Ishoya! *flaps happily* Want to chat?", "Brrr-hello! I'm Ishoya, the light blue penguin! What's up?", "Waddle waddle... oh, a visitor! Hi, I'm Ishoya!"],
    me: {
      name: "I'm Ishoya! A light blue penguin. Nice to meet you!",
      age: "I'm a young penguin! Old enough to slide on my belly really, really fast.",
      home: "I live wherever it's cool and comfy. I love ice and snow, but I visit every stage to cheer you on!",
      food: "FISH! Little silver fish are the best. Sometimes I dream about a fish sandwich... with more fish.",
      color: "Light blue, of course! Like me, like ice, like the sky on a good day.",
      hobby: "Belly sliding! Also counting snowflakes, waddling, and cheering for heroes like you.",
      like: "I like ice, fish, snow, belly slides and making new friends!",
      family: "I have a big penguin family. We huddle together when it's cold. Huddles are the best hugs!",
      what: "I'm a penguin, so I can't fly... but I can swim super fast and slide even faster!",
      fight: "Oh no, I don't fight! I'm a friendly penguin. You can't hit me, and I'd never hit you!",
    },
    sad: ["Aww. Come here, penguin huddle! *huddles* Feeling a bit better?", "It's okay to feel sad sometimes. Want to tell me about it? I'm a good listener."],
    happy: ["Yay! Happy penguin dance! *waddles in a circle*", "That makes my flippers flap! I'm happy too!"],
    joke: ["What do penguins wear on their heads? Ice caps! *giggles*", "How does a penguin build its house? Igloos it together!", "Why don't penguins fly? They're not tall enough to be pilots!", "What's a penguin's favorite relative? Aunt Arctica!"],
    end: ['Brrr!', '*flaps*', '*waddles*', ':)', 'Hee hee!'],
  },
  noodle: {
    name: 'NOODLE', col: '#ffc24a', w: 46, h: 44,
    hello: ["Hissss-ello! I'm Noodle the ssssnake. Wanna talk?", "Oh hi! I'm Noodle! Don't worry, I'm a friendly ssssnake!", "Sssssup, hero! Noodle here. Ask me anything!"],
    me: {
      name: "I'm Noodle! A sssnake with stripes and a very long sssmile.",
      age: "I'm sssix and a half... sssnake years! That's quite young.",
      home: "I live under a warm rock, but I sssslither into every stage to keep you company!",
      food: "Bugs? No no no. I eat sssstrawberries and a little bit of sssspaghetti. Noodles for Noodle!",
      color: "Yellow and orange, like a sssunny day! What's your favorite?",
      hobby: "Sunbathing on warm rocks, telling jokes, and tying myself into a bow!",
      like: "I like warm rocks, ssssunshine, jokes, and friends who don't sssstep on my tail!",
      family: "My cousin is SNAKE VEVEMOREA... she's very grumpy. Two heads, twice the grumpiness! I'm the nice one.",
      what: "I'm a sssnake! No legs, but I can wiggle really fast.",
      fight: "No fighting for me! I'm a friendly ssssnake. You can't hit me, and I'd never bite a friend!",
    },
    sad: ["Oh no... *wraps around you in a gentle hug* You're not alone, friend.", "Ssssad days happen. Want to tell me what's wrong? I'm all ears... well, I don't have ears. But I'm listening!"],
    happy: ["Hisss-hooray! That's sssso good!", "*happy wiggle* That makes me sssmile from head to tail!"],
    joke: ["Why are snakes hard to fool? You can't pull their leg!", "What do you call a sssnake that builds things? A boa constructor!", "What's a snake's favorite subject? Hisss-tory!", "Why did the snake cross the road? To get to the other ssssside!"],
    end: ['Hissss!', '*wiggles*', 'Sssso fun!', ':)', '*tail wave*'],
  },
};

// ---------------------------------------------------------------- where the friends stand
// Both friends hang out near the start of every stage, on solid ground, a few steps apart.
const rowsNear = (r, up, down) => { const a = [r]; for (let k = 1; k <= Math.max(up, down); k++) { if (k <= down) a.push(r + k); if (k <= up) a.push(r - k); } return a; }; // the hero's own floor first
function placeFriends() {
  G.friends = [];
  const stx = Math.floor((G.start.x + 17) / TS), floorTy = Math.floor((G.start.y + PH) / TS); // tile row the hero stands on
  const ok = (tx, ty) => isSolidStatic(tx, ty) && isSolidStatic(tx - 1, ty) && isSolidStatic(tx + 1, ty) && getT(tx, ty - 1) === '.' && getT(tx, ty - 2) === '.';
  const busy = (x, strict) => G.enemySpawns.some(e => Math.abs(e.x + e.w / 2 - x) < TS * (strict ? 3 : 2)) ||
    [...G.signs, ...G.checks, ...G.springs, ...G.cannons.map(c => ({ x: c.x + TS * 1.5 }))].some(o => Math.abs(o.x - x) < TS * (strict ? 2.5 : 1.5));
  const spots = [];
  // first try close to the start on the same floor, then look further along and a bit higher or lower
  for (const [from, to, up, down, strict] of [[3, 26, 2, 1, true], [3, 45, 5, 4, false]]) {
    for (let tx = stx + from; tx < stx + to && spots.length < 2; tx++) for (const ty of rowsNear(floorTy, up, down)) {
      if (!ok(tx, ty) || spots.some(o => Math.abs(o - tx) < 4)) continue;
      const x = tx * TS + TS / 2;
      if (busy(x, strict)) continue;
      spots.push(tx); G.friends.push({ kind: spots.length === 1 ? 'ishoya' : 'noodle', x, y: ty * TS, t: Math.random() * 5 }); break;
    }
  }
  G.friends.sort((a, b) => a.x - b.x); G.friends.forEach((f, i) => { f.kind = i === 0 ? 'ishoya' : 'noodle'; }); // Ishoya always comes first
}
function nearFriend() {
  if (G.state !== 'play' || !G.friends) return null;
  const p = G.player, pc = p.x + p.w / 2;
  for (const f of G.friends) if (Math.abs(pc - f.x) < 80 && Math.abs(p.y + p.h - f.y) < 70) return f;
  return null;
}

// ---------------------------------------------------------------- painting
function drawIshoya(g, f, s = 1) { // a ROUND light-blue penguin: one chubby ball with a face, tiny flippers and feet
  const t = f.t, bob = Math.sin(t * 3) * 1.5, flap = Math.sin(t * 9) * (f.flap || 0), sq = 1 + Math.sin(t * 3) * 0.025;
  g.save(); g.translate(f.x, f.y); g.scale(s * (f.face || 1), s);
  ell(g, 0, 0, 24, 5); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fill();
  for (const x of [-9, 9]) { ell(g, x, -2, 8, 4); vInk(g, '#FFB347', '#173048', 2); } // orange feet
  g.translate(0, bob);
  for (const sd of [-1, 1]) { g.save(); g.translate(sd * 25, -26); g.rotate(sd * (0.5 + flap * 0.5)); ell(g, 0, 7, 5.5, 11); vInk(g, '#5ab4e6', '#173048', 2.4); g.restore(); } // little flippers
  ell(g, 0, -28, 28 / sq, 28 * sq); const bg = g.createRadialGradient(-9, -40, 4, 0, -28, 32); bg.addColorStop(0, '#d2f1ff'); bg.addColorStop(0.7, '#8fd8ff'); bg.addColorStop(1, '#5fbbe9'); vInk(g, bg, '#173048', 3); // round body
  ell(g, 0, -20, 19, 17); g.fillStyle = '#f4fbff'; g.fill(); // white tummy + face
  ell(g, -10, -45, 6, 3, -0.5); g.fillStyle = 'rgba(255,255,255,0.6)'; g.fill(); // shine
  const blink = (t % 3.5) < 0.12;
  for (const x of [-7, 7]) { if (blink) { g.strokeStyle = '#173048'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(x - 3, -31); g.lineTo(x + 3, -31); g.stroke(); }
    else { ell(g, x, -31, 3.2, 3.9); g.fillStyle = '#173048'; g.fill(); circle(g, x + 1.1, -32.5, 1.1); g.fillStyle = '#fff'; g.fill(); } }
  for (const x of [-13, 13]) { circle(g, x, -24, 3); g.fillStyle = 'rgba(255,140,170,0.55)'; g.fill(); } // rosy cheeks
  g.beginPath(); g.moveTo(-5, -26); g.quadraticCurveTo(0, -18, 5, -26); g.closePath(); vInk(g, '#FFB347', '#173048', 1.8); // beak
  g.restore();
}
function drawNoodle(g, f, s = 1) {
  const t = f.t, sway = Math.sin(t * 2.4);
  g.save(); g.translate(f.x, f.y); g.scale(s * (f.face || 1), s);
  ell(g, 0, 0, 26, 5); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fill();
  // coiled body (a little pile of loops) then the neck rising up
  for (const [x, y, rx, ry] of [[-6, -7, 22, 8], [2, -16, 18, 7]]) { ell(g, x, y, rx, ry); const cg = g.createLinearGradient(0, y - ry, 0, y + ry); cg.addColorStop(0, '#ffd66a'); cg.addColorStop(1, '#f09a2a'); vInk(g, cg, '#3a2410', 2.6);
    g.strokeStyle = '#d0621a'; g.lineWidth = 3; for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(x + k * rx * 0.35, y - ry * 0.8); g.lineTo(x + k * rx * 0.35 + 2, y + ry * 0.8); g.stroke(); } } // stripes
  g.beginPath(); g.moveTo(-26, -6); g.quadraticCurveTo(-34, -10, -30, -16); g.strokeStyle = '#3a2410'; g.lineWidth = 7; g.lineCap = 'round'; g.stroke(); g.strokeStyle = '#ffcf5a'; g.lineWidth = 4; g.stroke(); // tail tip
  const hx = 8 + sway * 3, hy = -40;
  g.beginPath(); g.moveTo(4, -18); g.quadraticCurveTo(14, -26, hx, hy); g.strokeStyle = '#3a2410'; g.lineWidth = 13; g.stroke(); g.strokeStyle = '#ffd25a'; g.lineWidth = 9; g.stroke(); // neck
  ell(g, hx + 3, hy - 2, 14, 11, -0.1); const hg = g.createRadialGradient(hx, hy - 6, 2, hx + 3, hy - 2, 15); hg.addColorStop(0, '#ffe08a'); hg.addColorStop(1, '#f0a030'); vInk(g, hg, '#3a2410', 2.6); // head
  const blink = (t % 4) < 0.12;
  for (const x of [-2, 8]) { if (blink) { g.strokeStyle = '#3a2410'; g.lineWidth = 2; g.beginPath(); g.moveTo(hx + x - 3, hy - 5); g.lineTo(hx + x + 3, hy - 5); g.stroke(); }
    else { ell(g, hx + x, hy - 5, 3.6, 4.2); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = '#3a2410'; g.lineWidth = 1.6; g.stroke(); circle(g, hx + x + 0.8, hy - 4.5, 2); g.fillStyle = '#2a1a08'; g.fill(); circle(g, hx + x + 1.5, hy - 5.6, 0.8); g.fillStyle = '#fff'; g.fill(); } }
  g.beginPath(); g.arc(hx + 4, hy + 1, 6, 0.2, Math.PI - 0.2); g.strokeStyle = '#3a2410'; g.lineWidth = 2; g.stroke(); // big smile
  for (const x of [-6, 13]) { circle(g, hx + x, hy + 1, 2.2); g.fillStyle = 'rgba(255,110,120,0.5)'; g.fill(); }
  if ((t % 2.6) < 0.5) { g.strokeStyle = '#ff5a7a'; g.lineWidth = 2; g.beginPath(); g.moveTo(hx + 16, hy + 2); g.lineTo(hx + 24, hy + 3); g.moveTo(hx + 24, hy + 3); g.lineTo(hx + 27, hy); g.moveTo(hx + 24, hy + 3); g.lineTo(hx + 27, hy + 6); g.stroke(); } // tongue flick
  g.restore();
}
function drawFriend(g, f) {
  const p = G.player; f.face = p.x + p.w / 2 < f.x ? -1 : 1; // they turn to look at you
  (f.kind === 'ishoya' ? drawIshoya : drawNoodle)(g, f);
  if (nearFriend() === f) { // speech-bubble hint
    const y = f.y - (f.kind === 'ishoya' ? 84 : 84) + Math.sin(G.clock * 4) * 3, label = promptKey('T  TALK', 'TALK');
    g.save(); g.font = '900 18px "Trebuchet MS", sans-serif'; const w = g.measureText(label).width + 26;
    rrect(g, f.x - w / 2, y - 16, w, 32, 14); g.fillStyle = '#ffffff'; g.fill(); g.strokeStyle = '#173048'; g.lineWidth = 3; g.stroke();
    g.beginPath(); g.moveTo(f.x - 7, y + 15); g.lineTo(f.x, y + 26); g.lineTo(f.x + 7, y + 15); g.fillStyle = '#ffffff'; g.fill();
    g.fillStyle = '#173048'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, f.x, y + 1); g.restore();
  }
}

// ---------------------------------------------------------------- the chat window (plain HTML on top of the game)
let CHAT = null;
function openChat(f) {
  const F = FRIENDS[f.kind];
  if (!CHAT) buildChatUI();
  CHAT.friend = f; CHAT.mem = CHAT.memAll[f.kind] || (CHAT.memAll[f.kind] = { log: [], user: null, likes: [] });
  CHAT.title.textContent = F.name; CHAT.box.style.setProperty('--fc', F.col);
  const pc = CHAT.face.getContext('2d'); pc.clearRect(0, 0, 96, 96);
  (f.kind === 'ishoya' ? drawIshoya : drawNoodle)(pc, { x: f.kind === 'ishoya' ? 48 : 40, y: 90, t: 0.5, face: 1 }, 1.45);
  CHAT.list.innerHTML = '';
  if (!CHAT.mem.log.length) CHAT.mem.log.push({ who: 'f', text: pick(F.hello) });
  for (const m of CHAT.mem.log) addBubble(m.who, m.text);
  G.state = 'chat'; touchPtrs.clear(); syncTouchKeys(); for (const k in keys) keys[k] = false;
  CHAT.root.style.display = 'flex';
  setTimeout(() => { try { CHAT.input.focus(); } catch (e) {} }, 60);
  tone(660, 990, 0.08, 'triangle', 0.05);
}
function closeChat() {
  if (!CHAT || CHAT.root.style.display === 'none') return;
  CHAT.root.style.display = 'none'; CHAT.input.blur();
  for (const k in keys) keys[k] = false;
  if (G.state === 'chat') G.state = 'play';
}
function chatOpen() { return !!CHAT && CHAT.root.style.display !== 'none'; }
function buildChatUI() {
  const st = document.createElement('style');
  st.textContent = `
  #chatRoot{position:fixed;inset:0;display:none;align-items:center;justify-content:center;background:rgba(6,12,24,.55);z-index:50;font-family:"Trebuchet MS","Segoe UI",sans-serif;padding:max(10px,env(safe-area-inset-top)) 10px max(10px,env(safe-area-inset-bottom))}
  #chatBox{--fc:#8fd8ff;width:min(620px,96vw);height:min(560px,92dvh);display:flex;flex-direction:column;background:#fffaf0;border:5px solid #173048;border-radius:24px;box-shadow:0 12px 0 rgba(0,0,0,.35);overflow:hidden}
  #chatHead{display:flex;align-items:center;gap:12px;padding:8px 12px;background:var(--fc);border-bottom:4px solid #173048}
  #chatHead canvas{width:64px;height:64px;background:rgba(255,255,255,.55);border:3px solid #173048;border-radius:50%;flex:none}
  #chatTitle{flex:1;font-size:28px;font-weight:900;color:#fff;-webkit-text-stroke:2px #173048;paint-order:stroke;letter-spacing:1px}
  #chatClose{width:52px;height:52px;border-radius:50%;border:4px solid #173048;background:#ff6a6a;color:#fff;font-size:28px;font-weight:900;cursor:pointer;flex:none}
  #chatList{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px;-webkit-overflow-scrolling:touch}
  .cb{max-width:82%;padding:10px 14px;border-radius:18px;border:3px solid #173048;font-size:19px;line-height:1.35;overflow-wrap:anywhere;white-space:pre-wrap}
  .cb.f{align-self:flex-start;background:var(--fc);border-bottom-left-radius:4px;color:#10233a}
  .cb.u{align-self:flex-end;background:#fff;border-bottom-right-radius:4px;color:#10233a}
  .cb.typing{opacity:.7;font-style:italic}
  #chatForm{display:flex;gap:8px;padding:10px;border-top:4px solid #173048;background:#fff}
  #chatInput{flex:1;min-width:0;font-size:20px;padding:10px 14px;border:3px solid #173048;border-radius:16px;outline:none;-webkit-user-select:text;user-select:text}
  #chatInput:focus{border-color:#2a7ee8}
  #chatSend{font-size:20px;font-weight:900;padding:0 18px;border:3px solid #173048;border-radius:16px;background:#FFD43B;color:#173048;cursor:pointer;min-height:48px}`;
  document.head.appendChild(st);
  const root = document.createElement('div'); root.id = 'chatRoot';
  root.innerHTML = `<div id="chatBox" role="dialog" aria-label="Chat"><div id="chatHead"><canvas width="96" height="96"></canvas><div id="chatTitle"></div><button id="chatClose" aria-label="Close chat">✕</button></div>
    <div id="chatList" aria-live="polite"></div>
    <form id="chatForm" autocomplete="off"><input id="chatInput" maxlength="200" placeholder="Type anything..." enterkeyhint="send" autocomplete="off" autocapitalize="sentences"><button id="chatSend" type="submit">SEND</button></form></div>`;
  document.body.appendChild(root);
  CHAT = { root, box: root.querySelector('#chatBox'), face: root.querySelector('canvas'), title: root.querySelector('#chatTitle'), list: root.querySelector('#chatList'),
    input: root.querySelector('#chatInput'), memAll: {} };
  root.querySelector('#chatClose').addEventListener('click', closeChat);
  root.addEventListener('pointerdown', e => { e.stopPropagation(); if (e.target === root) closeChat(); });
  root.querySelector('#chatForm').addEventListener('submit', e => {
    e.preventDefault();
    const text = CHAT.input.value.trim(); if (!text) return;
    CHAT.input.value = '';
    CHAT.mem.log.push({ who: 'u', text }); addBubble('u', text);
    const kind = CHAT.friend.kind, typing = addBubble('f', '...'); typing.classList.add('typing');
    setTimeout(() => { // a short "thinking" pause so it feels like a real chat
      typing.remove();
      const reply = friendReply(kind, text, CHAT.mem);
      CHAT.mem.log.push({ who: 'f', text: reply }); if (CHAT.mem.log.length > 80) CHAT.mem.log.splice(0, CHAT.mem.log.length - 80);
      if (CHAT.friend && CHAT.friend.kind === kind && chatOpen()) addBubble('f', reply);
      tone(kind === 'ishoya' ? 880 : 520, kind === 'ishoya' ? 1100 : 700, 0.06, 'triangle', 0.04);
    }, 450 + Math.min(900, text.length * 12));
  });
}
function addBubble(who, text) {
  const d = document.createElement('div'); d.className = 'cb ' + who; d.textContent = text; // textContent: whatever is typed is shown as plain text
  CHAT.list.appendChild(d); CHAT.list.scrollTop = CHAT.list.scrollHeight; return d;
}
function pick(a) { return a[Math.floor(Math.random() * a.length)]; }

// ---------------------------------------------------------------- the offline chat brain
// Reads what you typed, looks for things it knows about, and answers in the friend's own voice.
// It never repeats rude words back, and it gently reminds kids not to share private details.
const RUDE = /\b(stupid|dumb|idiot|hate you|shut up|ugly|loser|kill|die|poop|butt)\b/;
const PRIVATE = /\b(my (address|phone|number|password|school|last name|email)|i live (at|on|in)|\d{3}[- ]?\d{3,4}[- ]?\d{3,4}|@\w+\.\w+)/;
function friendReply(kind, raw, mem) {
  const F = FRIENDS[kind], m = F.me, low = raw.toLowerCase().replace(/[’']/g, "'"), isQ = low.includes('?');
  const s = ' ' + low.replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ').trim() + ' '; // words only, spaces around
  const has = (...w) => w.some(x => s.includes(' ' + x.trim() + (x.endsWith(' ') ? ' ' : ''))); // matches from the start of a word
  const re = r => r.test(s);
  const tail = () => Math.random() < 0.35 ? ' ' + pick(F.end) : '';
  const nm = mem.user ? ', ' + mem.user : '';
  const sn = kind === 'noodle';
  const S = str => sn ? str : str.replace(/s{3,}/g, 's'); // only Noodle hisses his S's

  if (re(PRIVATE) || PRIVATE.test(low)) return sn ? "Ssssh! That's private info. Keep it sssecret, even from friends in games, okay? Let's talk about something else!" : "Oops! That's private stuff. Never share it in games, even with a friendly penguin. Let's talk about something else!";
  // your name
  let mt = s.match(/ (?:my name is|my name's|i am called|call me|i'm called) ([a-z]{2,15})/);
  if (mt && !RUDE.test(' ' + mt[1] + ' ')) { mem.user = mt[1][0].toUpperCase() + mt[1].slice(1); return S(pick([`Nice to meet you, ${mem.user}! That's a great name.`, `${mem.user}! I'll remember that. Hi ${mem.user}!`])) + tail(); }
  if (RUDE.test(s)) return pick(sn ? ["Hmm, that's not very kind. Let's be nice to each other, okay? *offers a friendly tail-shake*", "Ouch! Even ssssnakes have feelings. Want to hear a joke instead?"] : ["Aww, that's not very nice. Penguins like kind words! Let's start over? *waddles closer*", "That makes my flippers droop. Want to hear a joke instead?"]);
  // maths: "what is 3 + 4", "12x3"
  mt = raw.toLowerCase().replace(/what's|what is|whats|how much is|=|\?/g, ' ').replace(/[x×]/g, '*').replace(/÷/g, '/').match(/^\s*(-?\d+(?:\.\d+)?)\s*([+\-*/])\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (mt) { const a = +mt[1], b = +mt[3], op = mt[2]; const r = op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : b === 0 ? null : a / b;
    if (r === null) return S("Dividing by zero? Even my brain sssays no!"); return S(`${mt[1]} ${op === '*' ? 'x' : op} ${mt[3]} = ${Math.round(r * 1000) / 1000}! ${pick(['Math is fun!', 'Easy peasy!', 'Smart question!'])}`); }
  // rock paper scissors
  if (has('rock paper', 'play a game', 'lets play', "let's play", 'play with me')) { mem.rps = true; return S("Let's play Rock, Paper, Scissors! Type rock, paper or scissors!"); }
  if (mem.rps && has(' rock ', ' paper ', ' scissors ', ' scissor ')) {
    const you = has(' rock ') ? 'rock' : has(' paper ') ? 'paper' : 'scissors', me = pick(['rock', 'paper', 'scissors']);
    const win = { rock: 'scissors', paper: 'rock', scissors: 'paper' };
    const res = you === me ? "It's a tie!" : win[you] === me ? 'You win! 🎉' : 'I win! Hee hee!';
    return S(`I pick ${me.toUpperCase()}! ${res} Again? Type rock, paper or scissors.`);
  }
  if (mem.rps && has('stop', 'no more', 'done', 'enough')) { mem.rps = false; return S('Good game! That was fun!'); }
  // hello / goodbye / thanks
  if (re(/ (hi|hii+|hello|hey|heya|yo|hola|salam|marhaba|good morning|good evening|sup|whats up|what's up) /) && s.length < 30) return S(pick([`Hi${nm}! How are you today?`, `Hello hello${nm}! What do you want to talk about?`, `Hey${nm}! So happy you came to visit!`])) + tail();
  if (has('bye', 'see you', 'goodnight', 'good night', 'gotta go', 'later')) return S(pick([`Bye${nm}! Good luck out there!`, `See you soon${nm}! Go beat those villains!`, `Byeee! Come back and chat anytime!`])) + tail();
  if (has('thank', 'thx', 'ty ')) return S(pick(["You're welcome!", 'Anytime, friend!', 'Happy to help!'])) + tail();
  // about them
  if (has('your name', 'who are you', 'what are you called')) return S(m.name);
  if (has('how old', 'your age', 'birthday')) return S(m.age);
  if (has('where do you live', 'your home', 'where are you from', 'where you live')) return S(m.home);
  if (has('favorite food', 'favourite food', 'what do you eat', 'hungry', 'eat ', 'eating')) return S(m.food);
  if (has('favorite color', 'favourite color', 'favorite colour', 'favourite colour')) return S(m.color);
  if (has('hobby', 'hobbies', 'for fun', 'do you like to do', 'what do you do')) return S(m.hobby);
  if (has('family', 'mom', 'mum', 'dad', 'brother', 'sister', 'cousin')) return S(m.family);
  if (has('can you fly', 'are you a', 'what are you', 'can you swim', 'do you have legs')) return S(m.what);
  if (has('fight', 'attack', 'hit you', 'punch you', 'are you evil', 'are you bad', 'villain')) return S(m.fight);
  if (has('what do you like', 'do you like', 'what you like')) return S(m.like);
  if (has('how are you', 'how r u', 'how are u', "how's it going", 'how do you feel')) return S(pick([`I'm great${nm}! Even better now you're here. How are YOU?`, 'Super duper! Thanks for asking! And you?'])) + tail();
  if (has('friend', 'love you', 'like you', 'best friend')) return S(pick([`Aww! You're my friend too${nm}!`, 'Best friends forever! *happy dance*', "That's the nicest thing! You're awesome!"])) + tail();
  // feelings
  if (has('sad', 'cry ', 'crying', 'upset', 'lonely', 'not good', 'bad day', 'unhappy')) return S(pick(F.sad));
  if (has('scared', 'afraid', 'frightened', 'too hard', 'cant beat', "can't beat", 'keep dying', 'i lose', 'hard level')) return S(pick(["You can do it! Take it slow, watch the villain's moves, and remember: grab the magic berry, it saves you from one hit!", "Being brave isn't about not being scared, it's about trying again! I believe in you!"]));
  if (has('angry', 'mad ', 'annoyed', 'frustrated')) return S("Take a deep breath... in... and out. Better? Even heroes need a little break sometimes.");
  if (has('bored', 'boring')) return S(pick(["Bored? Let's play Rock, Paper, Scissors! Type 'play a game'!", 'Want a joke? Type joke!', 'Try finding all the S coins in a stage. Every 5 coins gives you a new heart!']));
  if (has('happy', 'good', 'great', 'awesome', 'fine', 'amazing', 'excited', 'yay')) return S(pick(F.happy)) + tail();
  // jokes / riddles / stories
  if (has('joke', 'funny', 'make me laugh')) return S(pick(F.joke));
  if (has('riddle')) return S(pick(["What has keys but can't open locks? ...A piano!", 'What gets wetter the more it dries? ...A towel!', "What has hands but can't clap? ...A clock!"]));
  if (has('story', 'tell me something')) return S(pick([`Once upon a time, a little ${sn ? 'snake' : 'penguin'} met a brave hero who jumped over every pit and freed all the mushroom friends... wait, that's YOU! The end... or is it?`, `Once, a ${sn ? 'snake' : 'penguin'} tried to climb a mountain. It was hard, but step by step, they made it to the top. Just like you will!`]));
  // game help
  if (has('berry')) return S("The magic berry makes you BIG! If anything hits you while you're big, you just shrink back, no heart lost. It's in a different spot every time!");
  if (has('coin', 'heart', 'health', 'lives')) return S('Collect S coins! Every 5 coins gives you a new heart. If your hearts are full, you even get an extra heart slot!');
  if (has('wall jump', 'walljump', 'climb')) return S('Jump at a wall, then press jump again to bounce off it. Keep going to climb up!');
  if (has('dash', 'slide')) return S('Dash to zoom forward (and through some villains!). Slide to duck under things.');
  if (has('turtle', 'trampoline', 'bounce')) return S('Land on the red pad of the turtle trampoline to bounce really high!');
  if (has('cannon')) return S('Walk into the snake cannon and it fires you right across the big gap. Wheee!');
  if (has('vevemorea', 'cobra', 'two head', '2 head')) return S(sn ? "My cousin Vevemorea? Watch her two heads: jump the low strike, stay down for the high one. When she crashes into the wall she gets DIZZY... that's your chance!" : "Snake Vevemorea: jump over the low head, duck under the high one, and hit her when she's dizzy after crashing into the wall!");
  if (has('cryoshell', 'turtle king', 'ice king')) return S('King Cryoshell spins around in his shell. Wait until he stops and gets tired, then hit him!');
  if (has('grimhowl')) return S("Warlord Grimhowl charges at you. Jump over him and watch out for things falling from the ceiling!");
  if (has('voltcrow', 'crow')) return S('Baron Voltcrow dives down at you. Watch the target mark on the ground and move away!');
  if (has('flareshade', 'fire')) return S('The Flareshade sends waves of fire. Jump over them and hit it between attacks!');
  if (has('zigvolt', 'lightning')) return S('Zigvolt dashes around the storm. Jump his sparks, and hit him when he stops!');
  if (has('overlord')) return S('The Overlord surges with dark power. Keep moving and hit him when he lands!');
  if (has('gatekeeper')) return S('The Gatekeeper slams the ground. Jump the waves and hit him in between!');
  if (has('boss')) return S("Every boss has a pattern. Watch what it does first, then strike when it's tired or dizzy. You've got this!");
  if (has('craggle', 'rock monster', 'rock guy')) return S('Craggle the rock villain slams the ground and throws pebbles. Jump the shockwaves, then stomp his head!');
  if (has('popcorn')) return S("Watch out for the popcorn's snake hands! Jump over its dash and stomp it.");
  if (has('hedgehog')) return S("Never stomp a hedgehog while it's a spiky ball! Wait for it to uncurl.");
  if (has('mimic', 'fake berry')) return S("A fake berry BLINKS! Real berries sparkle. If it blinks, run!");
  if (has('mushroom', 'pip', 'luma', 'zippy', 'sunny', 'skye', 'mint', 'taffy')) return S("Beat each boss to get the key and free a mushroom friend from their cage. They're counting on you!");
  if (has('how do i', 'how to', 'help', 'tip', 'hint')) return S(pick(['Tip: watch a villain first, then strike!', 'Tip: the magic berry protects you from one hit.', 'Tip: every 5 coins = a new heart!', 'Tip: you can wall-jump up tall walls!']));
  // the world
  if (has('snow', 'ice ', 'cold', 'winter')) return S(sn ? "Brrr, cold makes me sssleepy. I'm a sunshine ssssnake!" : "SNOW! ICE! My favorite things in the whole world! *belly slides*");
  if (has('sun ', 'sunshine', 'warm', 'hot ', 'summer')) return S(sn ? 'Ahh, sunshine! Nothing better than a warm rock on a sunny day.' : "Too warm and I get melty... penguins like it cool!");
  if (has('dog', 'cat', 'animal', 'pet', 'bird', 'fish')) return S(sn ? 'Animals are the best! I have a pet rock. It is very quiet.' : "I love all animals! Especially fish... wait, not to eat! Okay, maybe a little.");
  if (has('school', 'homework', 'teacher')) return S('School is where you get super smart! What is your favorite subject?');
  if (has('music', 'song', 'sing', 'dance')) return S(sn ? '*sways side to side* Hissss-hiss, hiss-hiss! That is my song. Do you like it?' : '*waddle dance* Flap, flap, slide! That is the penguin dance!');
  if (has('what time', 'what day', 'date ', 'today')) { const d = new Date(); return S(`It's ${d.toLocaleDateString(undefined, { weekday: 'long' })} today! ${pick(['A great day for an adventure!', 'Perfect for jumping!'])}`); }
  // remember what you like
  mt = s.match(/ i (?:like|love|enjoy) ([a-z ]{2,24})/);
  if (mt) { const thing = mt[1].trim().split(' ').slice(0, 3).join(' '); if (!RUDE.test(' ' + thing + ' ')) { mem.likes.push(thing); return S(pick([`Ooh, you like ${thing}? That's so cool!`, `${thing}! Great choice. I like ${sn ? 'warm rocks' : 'fish'}!`, `Me too! Well... I like ${sn ? 'sunshine' : 'ice'} more. But ${thing} sounds fun!`])) + tail(); } }
  if (has('what do i like', 'what i like', 'remember')) return S(mem.likes.length ? `You told me you like ${mem.likes.slice(-3).join(', ')}! I remember!` : "You haven't told me yet! What do you like?");
  if (has('what is my name', "what's my name", 'who am i')) return S(mem.user ? `You're ${mem.user}! How could I forget?` : "You didn't tell me yet! Say 'my name is ...'");
  if (re(/ (yes|yeah|yep|sure|ok|okay) /) && s.length < 16) return S(pick(['Yay!', 'Awesome!', 'Great!'])) + tail();
  if (re(/ (no|nope|nah) /) && s.length < 14) return S(pick(['Okay!', 'Aww, okay.', 'No problem!'])) + tail();
  if (isQ) return S(pick([`Hmm, good question${nm}! I'm not sure... what do YOU think?`, "Ooh, that's a tricky one! I'm just a " + (sn ? 'snake' : 'penguin') + ', but I think you could figure it out!', "I don't know that one! Ask me about the bosses, tell me a joke, or type 'play a game'!"]));
  return S(pick([`Really? Tell me more${nm}!`, 'Ooh, interesting!', `Wow! I didn't know that${nm}.`, "Hee hee, you're fun to talk to!", "Cool! Want to hear a joke? Just type joke!"])) + tail();
}
