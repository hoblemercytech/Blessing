const SUPABASE_URL = "https://iizllrqctsfcfsucobvq.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlpemxscnFjdHNmY2ZzdWNvYnZxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzExNDk0MDksImV4cCI6MjA4NjcyNTQwOX0.5mRiSpzZVnlO-TboPuHyZ7eQUp0Vyg_zxwQrBjuWXZg";
const db = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const $ = id => document.getElementById(id);
const fmt = c => "$" + (c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

let state = null, rotation = 0, isSpinning = false;

/* ---------- SOUND ---------- */
let audioCtx, tickTimer;
function getCtx() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}
function beep(freq, start, dur, type = "sine", vol = 0.15) {
  const ctx = getCtx(), o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + start;
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(ctx.destination);
  o.start(t); o.stop(t + dur + 0.05);
}
function startTicks() {
  let elapsed = 0, gap = 60;
  (function tick() {
    beep(900, 0, 0.04, "square", 0.05);
    elapsed += gap; gap *= 1.07;
    if (elapsed < 3800) tickTimer = setTimeout(tick, gap);
  })();
}
const playWin = () => [523, 659, 784, 1047].forEach((f, i) => beep(f, i * 0.12, 0.25, "triangle", 0.18));
function playFanfare() {
  [523, 659, 784, 1047, 1319].forEach((f, i) => beep(f, i * 0.13, 0.3, "triangle", 0.2));
  [523, 659, 784, 1047].forEach(f => beep(f, 0.8, 0.9, "sine", 0.12));
}
function boom() {
  if (typeof confetti !== "function") return;
  confetti({ particleCount: 180, spread: 110, origin: { y: 0.6 } });
  setTimeout(() => confetti({ particleCount: 100, spread: 140, origin: { y: 0.7 } }), 700);
}

/* ---------- DATA ---------- */
async function rpc(name, args) {
  const { data, error } = await db.rpc(name, args);
  if (error) throw new Error(error.message);
  return data;
}
async function refresh() { state = await rpc("get_state"); }

async function init() {
  try {
    const { data: { session } } = await db.auth.getSession();
    if (!session) {
      const { error } = await db.auth.signInAnonymously();
      if (error) throw error;
    }
    await refresh();
    render();
    if (state.spins_used >= 3) showFinal();
    if (state.spins_used >= 3 && state.flow && state.flow.step) openModal(state.flow.step);
  } catch (e) {
    $("spinInfo").textContent = "Could not connect. Please reload the page.";
    $("spinButton").disabled = true;
    console.error(e);
  }
}

function render() {
  $("balance").textContent = fmt(state.balance_cents);
  for (let i = 1; i <= 3; i++) $("dot" + i).classList.toggle("used", i <= state.spins_used);
  const btn = $("spinButton");
  if (state.spins_used >= 3) {
    btn.disabled = true;
    btn.textContent = "ALL 3 SPINS COMPLETED";
    $("spinInfo").textContent = "🎄 You've completed your Christmas game!";
  } else {
    btn.disabled = false;
    btn.textContent = state.spins_used ? "🎄 SPIN AGAIN" : "🎄 SPIN THE WHEEL";
    $("spinInfo").textContent = state.spins_used
      ? state.spins_used + " of 3 spins completed."
      : "Spin the wheel and discover your Christmas blessing.";
  }
  $("withdrawBtn").hidden = !(state.spins_used >= 3 && state.balance_cents >= 5000);
}

function showFinal() {
  const r = $("result");
  r.innerHTML = `
    <h3>🎉 Merry Christmas!</h3>
    <strong>${fmt(state.total_won_cents)}</strong>
    <p>Your total from 3 spins.</p>
    <p>Available balance: <b>${fmt(state.balance_cents)}</b></p>`;
  r.style.display = "block";
}

/* ---------- SPIN ---------- */
async function spinWheel() {
  if (isSpinning || !state || state.spins_used >= 3) return;
  isSpinning = true;
  const btn = $("spinButton");
  btn.disabled = true;
  btn.textContent = "SPINNING...";
  $("result").style.display = "none";
  getCtx();

  let res;
  try {
    res = await rpc("do_spin");
  } catch (e) {
    isSpinning = false;
    await refresh(); render();
    $("spinInfo").textContent = e.message;
    return;
  }

  startTicks();
  const seg = 360 / prizesCount;
  const target = 360 - (res.prize_index * seg + seg / 2) + (Math.random() * 24 - 12);
  rotation = rotation - (rotation % 360) + 1800 + target;
  $("wheel").style.transform = `rotate(${rotation}deg)`;

  setTimeout(async () => {
    clearTimeout(tickTimer);
    await refresh();
    isSpinning = false;
    const bal = $("balance");
    render();
    bal.classList.add("pop");
    setTimeout(() => bal.classList.remove("pop"), 300);

    if (state.spins_used >= 3) {
      showFinal(); playFanfare(); boom();
    } else {
      $("winAmount").textContent = "+" + fmt(res.prize_cents);
      $("result").innerHTML = `
        <h3>🎉 Congratulations!</h3>
        <strong id="winAmount">+${fmt(res.prize_cents)}</strong>
        <p>Your win has been added to your balance!</p>`;
      $("result").style.display = "block";
      playWin();
    }
  }, 4100);
}
const prizesCount = 8;

/* ---------- WITHDRAW MODAL ---------- */
const ORDER = ["details", "method", "amount", "token", "done"];

function err(m) { $("mErr").textContent = m || ""; }

function openModal(step) {
  let s = step || (state.flow && state.flow.step) || "details";
  if (s === "token" && !state.pending) s = "amount";
  $("wModal").classList.add("open");
  goStep(s);
}
function closeModal() { $("wModal").classList.remove("open"); }

function goStep(s) {
  err();
  document.querySelectorAll(".wstep").forEach(el => el.hidden = el.dataset.step !== s);
  const idx = s === "loading" ? 3 : ORDER.indexOf(s);
  document.querySelectorAll("#mDots i").forEach((d, i) => d.classList.toggle("on", i <= idx));
  const f = state.flow || {};
  if (s === "details") {
    $("fName").value = f.nickname || ""; $("fEmail").value = f.email || ""; $("fPurpose").value = f.purpose || "";
  }
  if (s === "method" && f.method) {
    const r = document.querySelector(`input[name=method][value="${f.method}"]`);
    if (r) r.checked = true;
  }
  if (s === "amount") $("availTxt").textContent = "Available: " + fmt(state.balance_cents);
  if (s === "token" && state.pending) {
    $("tokenSub").textContent = `Withdrawing ${fmt(state.pending.amount_cents)} via ${state.pending.method}. Enter your token to complete.`;
  }
}

async function submitDetails(e) {
  e.preventDefault(); err();
  try {
    await rpc("save_flow", { p_step: "method", p_data: {
      nickname: $("fName").value.trim(), email: $("fEmail").value.trim(), purpose: $("fPurpose").value.trim()
    }});
    await refresh(); goStep("method");
  } catch (x) { err(x.message); }
}

async function submitMethod(e) {
  e.preventDefault(); err();
  const m = document.querySelector("input[name=method]:checked");
  if (!m) return err("Pick a payment method");
  try {
    await rpc("save_flow", { p_step: "amount", p_data: { method: m.value } });
    await refresh(); goStep("amount");
  } catch (x) { err(x.message); }
}

function withdrawAll() { $("fAmount").value = (state.balance_cents / 100).toFixed(2); }

async function submitAmount(e) {
  e.preventDefault(); err();
  const cents = Math.round(parseFloat($("fAmount").value) * 100);
  if (!(cents >= 5000)) return err("Minimum is $50.00");
  if (cents > state.balance_cents) return err("That's more than your balance");
  goStep("loading");
  try {
    await Promise.all([
      rpc("request_withdrawal", { p_method: state.flow.method, p_amount_cents: cents }),
      new Promise(r => setTimeout(r, 1800))
    ]);
    await refresh(); goStep("token");
  } catch (x) { goStep("amount"); err(x.message); }
}

async function submitToken(e) {
  e.preventDefault(); err();
  try {
    const r = await rpc("verify_token", { p_token: $("fToken").value });
    await refresh(); render(); showFinal();
    $("doneTxt").innerHTML = `${fmt(r.amount_cents)} via ${r.method} was marked complete.<br><b>Your Blessing will be deposited in 2-3 days.</b>`;
    $("fToken").value = "";
    goStep("done"); playFanfare(); boom();
  } catch (x) { err(x.message); }
}

init();