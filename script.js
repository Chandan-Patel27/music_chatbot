const chatBox = document.getElementById("chat-box");
const userInput = document.getElementById("user-input");
const sendBtn = document.getElementById("send-btn");

let dialog = [];
let lastTracks = [];
let messageCount = 0;
let totalSongs = 0;
let moodTimeline = []; // [{emotion, label}]

const emotionEmojis = {
  joy: "😊", sadness: "😢", anger: "😠",
  fear: "😨", surprise: "😲", neutral: "😐"
};

const emotionColors = {
  joy: "#c8a96e", sadness: "#7eb8a4", anger: "#d97777",
  fear: "#a08bcc", surprise: "#e5a876", neutral: "#a0a095"
};

const moodBarWidths = {
  joy: "90%", sadness: "60%", anger: "80%",
  fear: "70%", surprise: "75%", neutral: "45%"
};

// ── Tab switching ──
function showTab(tab) {
  document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
  document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));
  document.getElementById("tab-" + tab).classList.add("active");
  document.getElementById("btn-" + tab).classList.add("active");
  if (tab === "dashboard") loadDashboard();
}

// ── Chat helpers ──
function addMessage(text, isUser = false) {
  const welcome = chatBox.querySelector(".welcome-msg");
  if (welcome) welcome.remove();

  const div = document.createElement("div");
  div.classList.add("chat-message", isUser ? "user-message" : "bot-message");
  div.innerText = text;
  chatBox.appendChild(div);
  chatBox.scrollTop = chatBox.scrollHeight;
}

function addMoodTag(emotion) {
  const tag = document.createElement("div");
  tag.classList.add("mood-tag");
  tag.innerHTML = `${emotionEmojis[emotion] || "🎵"} Detected mood: <strong style="color:var(--text);margin-left:4px">${emotion}</strong>`;
  chatBox.appendChild(tag);
  chatBox.scrollTop = chatBox.scrollHeight;
}

function addRecommendations(tracks, emotion) {
  if (!tracks || tracks.length === 0) return;

  const strip = document.createElement("div");
  strip.classList.add("reco-strip");

  const label = document.createElement("div");
  label.classList.add("reco-label");
  label.innerText = `🎵 Songs for your ${emotion} mood`;
  strip.appendChild(label);

  const cards = document.createElement("div");
  cards.classList.add("reco-cards");

  tracks.slice(0, 4).forEach(track => {
    const card = document.createElement("div");
    card.classList.add("reco-card");
    const name = track.name || "Unknown";
    const artist = track.artist?.name || track.artist || "Unknown";
    const url = track.url || "#";
    card.innerHTML = `
      <div class="reco-song" title="${name}">${name}</div>
      <div class="reco-artist" title="${artist}">${artist}</div>
      <a class="reco-link" href="${url}" target="_blank">▶ Listen</a>
    `;
    cards.appendChild(card);
  });

  strip.appendChild(cards);
  chatBox.appendChild(strip);
  chatBox.scrollTop = chatBox.scrollHeight;
}

function showTyping() {
  const div = document.createElement("div");
  div.classList.add("typing-indicator");
  div.id = "typing";
  div.innerHTML = `<div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div>`;
  chatBox.appendChild(div);
  chatBox.scrollTop = chatBox.scrollHeight;
}

function removeTyping() {
  const t = document.getElementById("typing");
  if (t) t.remove();
}

// ── Sidebar updates ──
function updateSidebar(emotion) {
  document.getElementById("current-emotion").innerText =
    (emotionEmojis[emotion] || "🎵") + " " + emotion;

  const bar = document.getElementById("mood-bar");
  bar.style.width = moodBarWidths[emotion] || "50%";
  bar.style.background = emotionColors[emotion] || "#c8a96e";

  document.getElementById("stat-messages").innerText = messageCount;
  document.getElementById("stat-songs").innerText = totalSongs;
}

// ── Main send handler ──
async function handleUserInput() {
  const msg = userInput.value.trim();
  if (!msg) return;

  userInput.value = "";
  sendBtn.disabled = true;
  messageCount++;
  dialog.push(msg);
  addMessage(msg, true);
  showTyping();

  try {
    const res = await fetch("http://127.0.0.1:5000/get_response", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dialog, tracks: lastTracks })
    });

    if (!res.ok) throw new Error("Server error");
    const data = await res.json();

    const botText = data.generated_response;
    const emotion = data.emotion;
    const apiKey = data.api_key;

    removeTyping();
    addMessage(botText);
    dialog.push(botText);

    // Mood tag + sidebar
    addMoodTag(emotion);
    moodTimeline.push({ emotion, label: msg.slice(0, 20) });
    updateSidebar(emotion);

    // Fetch Last.fm tracks
    try {
      const lfRes = await fetch(
        `https://ws.audioscrobbler.com/2.0/?method=tag.gettoptracks&tag=${emotion}&api_key=${apiKey}&format=json&limit=4`
      );
      if (lfRes.ok) {
        const lfData = await lfRes.json();
        const tracks = lfData?.tracks?.track || [];
        lastTracks = tracks.map(t => ({ name: t.name, artist: t.artist?.name || "Unknown", url: t.url }));
        totalSongs += tracks.length;
        addRecommendations(tracks, emotion);
      }
    } catch (_) { /* silent fail on lastfm */ }

  } catch (err) {
    removeTyping();
    addMessage("Oops! Couldn't reach the server. Make sure main.py is running. 🔌");
    console.error(err);
  }

  sendBtn.disabled = false;
  userInput.focus();
}

// ── Dashboard ──
async function loadDashboard() {
  try {
    const res = await fetch("http://127.0.0.1:5000/analytics");
    if (!res.ok) throw new Error();
    const data = await res.json();

    const emotions = data.emotions || {};
    const artists = data.top_artists || [];
    const songs = data.top_songs || [];

    // KPIs
    const totalSongCount = Object.values(data.songs || {}).reduce((a, b) => a + b, 0);
    document.getElementById("kpi-total-songs").innerText = songs.length || totalSongs;
    document.getElementById("kpi-total-artists").innerText = artists.length;
    const topMood = Object.entries(emotions).sort((a, b) => b[1] - a[1])[0];
    document.getElementById("kpi-top-mood").innerText = topMood
      ? (emotionEmojis[topMood[0]] || "") + " " + topMood[0]
      : "—";
    document.getElementById("kpi-sessions").innerText = messageCount;

    renderEmotionChart(emotions);
    renderArtistsList(artists);
    renderLeaderboard(songs);
    renderDonut(emotions);
    renderTimeline();

  } catch {
    document.getElementById("kpi-total-songs").innerText = totalSongs;
    document.getElementById("kpi-sessions").innerText = messageCount;
    document.getElementById("emotion-chart").innerHTML = `<div class="empty-state">Chat first to see analytics!</div>`;
    document.getElementById("artists-list").innerHTML = `<div class="empty-state">No data yet</div>`;
    document.getElementById("songs-leaderboard").innerHTML = `<div class="empty-state">No data yet</div>`;
    renderTimeline();
  }
}

function renderEmotionChart(emotions) {
  const container = document.getElementById("emotion-chart");
  const entries = Object.entries(emotions);
  if (entries.length === 0) {
    container.innerHTML = `<div class="empty-state">No emotion data yet</div>`;
    return;
  }
  const max = Math.max(...entries.map(e => e[1]));
  container.innerHTML = entries
    .sort((a, b) => b[1] - a[1])
    .map(([emotion, count]) => `
      <div class="bar-row">
        <span class="bar-label">${emotionEmojis[emotion] || ""} ${emotion}</span>
        <div class="bar-track">
          <div class="bar-fill ${emotion}" style="width:${Math.round((count / max) * 100)}%"></div>
        </div>
        <span class="bar-count">${count}</span>
      </div>
    `).join("");
}

function renderArtistsList(artists) {
  const container = document.getElementById("artists-list");
  if (artists.length === 0) {
    container.innerHTML = `<div class="empty-state">No artist data yet</div>`;
    return;
  }
  container.innerHTML = artists.map((a, i) => `
    <div class="rank-item">
      <span class="rank-num">${i + 1}</span>
      <span class="rank-name">${a.name}</span>
      <span class="rank-count">${a.count} plays</span>
    </div>
  `).join("");
}

function renderLeaderboard(songs) {
  const container = document.getElementById("songs-leaderboard");
  const medals = ["🥇", "🥈", "🥉", "4️⃣", "5️⃣"];
  if (songs.length === 0) {
    container.innerHTML = `<div class="empty-state">No songs tracked yet — start chatting!</div>`;
    return;
  }
  container.innerHTML = songs.map((s, i) => `
    <div class="lb-item">
      <span class="lb-medal">${medals[i] || (i + 1)}</span>
      <span class="lb-name">${s.name}</span>
      <span class="lb-plays">${s.count} plays</span>
    </div>
  `).join("");
}

function renderDonut(emotions) {
  const canvas = document.getElementById("mood-donut");
  const legend = document.getElementById("donut-legend");
  const ctx = canvas.getContext("2d");
  const entries = Object.entries(emotions);

  if (entries.length === 0) {
    ctx.clearRect(0, 0, 160, 160);
    legend.innerHTML = `<div class="empty-state">No data</div>`;
    return;
  }

  const total = entries.reduce((s, e) => s + e[1], 0);
  const cx = 80, cy = 80, r = 60, inner = 38;
  let angle = -Math.PI / 2;

  ctx.clearRect(0, 0, 160, 160);

  entries.forEach(([emotion, count]) => {
    const slice = (count / total) * 2 * Math.PI;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, angle, angle + slice);
    ctx.closePath();
    ctx.fillStyle = emotionColors[emotion] || "#ccc";
    ctx.fill();
    angle += slice;
  });

  // Donut hole
  ctx.beginPath();
  ctx.arc(cx, cy, inner, 0, 2 * Math.PI);
  ctx.fillStyle = "#ffffff";
  ctx.fill();

  // Legend
  legend.innerHTML = entries.map(([emotion, count]) => `
    <div class="legend-item">
      <div class="legend-dot" style="background:${emotionColors[emotion] || '#ccc'}"></div>
      <span style="text-transform:capitalize">${emotion}</span>
      <span style="margin-left:auto;color:var(--text-muted)">${Math.round((count/total)*100)}%</span>
    </div>
  `).join("");
}

function renderTimeline() {
  const container = document.getElementById("mood-timeline");
  if (moodTimeline.length === 0) {
    container.innerHTML = `<div class="empty-state">Your mood changes will appear here as you chat</div>`;
    return;
  }
  container.innerHTML = moodTimeline.map((item, i) => `
    <div class="timeline-bar"
      style="background:${emotionColors[item.emotion] || '#ccc'};height:${30 + Math.random() * 50}px"
      data-tip="${emotionEmojis[item.emotion] || ''} ${item.emotion}">
    </div>
  `).join("");
}

// Enter key
userInput.addEventListener("keydown", e => {
  if (e.key === "Enter") handleUserInput();
});