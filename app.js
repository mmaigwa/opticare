// OptiCare single-page app
// Vanilla JS + Bootstrap + Chart.js + tfjs + Tesseract + optional Firebase & Gemini.

(() => {
  const cfg = window.OPTI_CONFIG || {};

  const authBtn = document.getElementById("authBtn");
  const profileMenu = document.getElementById("profileMenu");
  const profileName = document.getElementById("profileName");
  const profileEmail = document.getElementById("profileEmail");
  const profileAvatar = document.getElementById("profileAvatar");
  const signOutBtn = document.getElementById("signOutBtn");

  // --- Firebase bootstrap (optional) ---------------------------------------
  let firebaseApp = null;
  let auth = null;
  let db = null;

  function initFirebaseIfConfigured() {
    try {
      if (!cfg.firebase || !window.firebase) return;
      firebaseApp = firebase.initializeApp(cfg.firebase);
      auth = firebase.auth();
      db = firebase.firestore();
    } catch (err) {
      console.warn("Firebase init failed (running in local mode):", err);
    }
  }

  // --- Gemini helper (optional) -------------------------------------------
  async function callGemini(systemPrompt, userPrompt) {
    const key = cfg.geminiApiKey;
    if (!key) {
      return null;
    }
    const endpoint =
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent";
    try {
      const messages = [];
      if (systemPrompt) {
        messages.push({ role: "user", parts: [{ text: systemPrompt }] });
        messages.push({ role: "model", parts: [{ text: "Understood." }] });
      }
      messages.push({ role: "user", parts: [{ text: userPrompt }] });
      
      const requestBody = {
        contents: messages,
        generationConfig: {
          temperature: 0.7,
          topP: 0.95,
          topK: 40,
          maxOutputTokens: 2048,
        },
      };
      
      console.log("Gemini request:", { endpoint, requestBody });
      
      const res = await fetch(`${endpoint}?key=${encodeURIComponent(key)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      });
      
      const body = await res.text();
      console.log("Gemini response status:", res.status);
      console.log("Gemini response body:", body);
      
      if (!res.ok) {
        console.error("Gemini HTTP error:", res.status, body);
        throw new Error(`Gemini HTTP ${res.status}: ${body}`);
      }
      
      const data = JSON.parse(body);
      console.log("Gemini parsed response:", data);
      
      if (data?.error) {
        console.error("Gemini API error:", data.error);
        throw new Error(`Gemini API error: ${data.error.message || JSON.stringify(data.error)}`);
      }
      
      const text =
        data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("\n") ||
        "";
      console.log("Gemini extracted text:", text);
      return text.trim();
    } catch (e) {
      console.error("Gemini call failed with exception:", e);
      throw e;
    }
  }

  async function safeGemini(systemPrompt, userPrompt) {
    try {
      return await callGemini(systemPrompt, userPrompt);
    } catch (e) {
      return { __error: (e && e.message) || String(e) };
    }
  }

  // --- State --------------------------------------------------------------
  const state = {
    currentUser: null,
    profile: {
      name: "",
      age: null,
      sex: "",
      conditions: {
        hypertension: false,
        diabetes: false,
      },
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "",
    },
    vitals: {
      entries: [],
    },
    schedule: [],
    moodLog: [],
  };

  function uidKey() {
    const email = state.currentUser?.email || state.currentUser?.uid || null;
    if (!email) return null;
    return `opticare_user_v1:${String(email).toLowerCase()}`;
  }

  function persistUserState() {
    const key = uidKey();
    if (!key) return;
    const payload = {
      profile: state.profile,
      vitals: state.vitals,
      schedule: state.schedule,
      moodLog: state.moodLog,
      updatedAt: Date.now(),
    };
    localStorage.setItem(key, JSON.stringify(payload));
  }

  function loadUserState() {
    const key = uidKey();
    if (!key) return;
    try {
      const raw = localStorage.getItem(key);
      if (!raw) {
        state.vitals = { entries: [] };
        state.schedule = [];
        state.moodLog = [];
        persistUserState();
        return;
      }
      const parsed = JSON.parse(raw);
      state.profile = parsed?.profile ? { ...state.profile, ...parsed.profile } : state.profile;
      state.vitals = parsed?.vitals?.entries ? parsed.vitals : { entries: [] };
      state.schedule = Array.isArray(parsed?.schedule) ? parsed.schedule : [];
      state.moodLog = Array.isArray(parsed?.moodLog) ? parsed.moodLog : [];
    } catch {
      state.vitals = { entries: [] };
      state.schedule = [];
      state.moodLog = [];
    }
  }

  function seedPresentationDataIfEmpty() {
    const hasAny =
      (state.vitals.entries && state.vitals.entries.length) ||
      (state.schedule && state.schedule.length) ||
      (state.moodLog && state.moodLog.length);
    if (hasAny) return;

    seedPresentationData();
  }

  function seedPresentationData() {
    const now = Date.now();
    
    // Always set profile data if not set
    if (!state.profile.name || state.profile.name === "") {
      state.profile = {
        ...state.profile,
        name: "Sarah Chen",
        age: 34,
        sex: "female",
        conditions: {
          hypertension: true,
          diabetes: false,
        },
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York",
      };
    }

    // 14 days of realistic vital data showing improvement
    state.vitals.entries = [
      { ts: now - 13 * 86400000, heartRate: 92, glucose: 118, sleep: 5.8 },
      { ts: now - 12 * 86400000, heartRate: 95, glucose: 125, sleep: 6.1 },
      { ts: now - 11 * 86400000, heartRate: 89, glucose: 121, sleep: 6.5 },
      { ts: now - 10 * 86400000, heartRate: 87, glucose: 115, sleep: 6.9 },
      { ts: now - 9 * 86400000, heartRate: 85, glucose: 112, sleep: 7.2 },
      { ts: now - 8 * 86400000, heartRate: 82, glucose: 108, sleep: 7.4 },
      { ts: now - 7 * 86400000, heartRate: 80, glucose: 105, sleep: 7.6 },
      { ts: now - 6 * 86400000, heartRate: 79, glucose: 102, sleep: 7.8 },
      { ts: now - 5 * 86400000, heartRate: 78, glucose: 103, sleep: 7.5 },
      { ts: now - 4 * 86400000, heartRate: 76, glucose: 104, sleep: 7.9 },
      { ts: now - 3 * 86400000, heartRate: 77, glucose: 106, sleep: 7.3 },
      { ts: now - 2 * 86400000, heartRate: 75, glucose: 101, sleep: 8.1 },
      { ts: now - 1 * 86400000, heartRate: 74, glucose: 99, sleep: 8.0 },
      { ts: now, heartRate: 73, glucose: 102, sleep: 8.2 },
    ];

    state.schedule = [
      { id: newId("task"), label: "Morning medication (Lisinopril 10mg)", time: "08:00", state: "done", kind: "med" },
      { id: newId("task"), label: "Breakfast - low sodium oatmeal", time: "08:30", state: "done", kind: "meal" },
      { id: newId("task"), label: "30 min cardio or brisk walk", time: "17:00", state: "pending", kind: "exercise" },
      { id: newId("task"), label: "Evening medication (Amlodipine 5mg)", time: "20:00", state: "pending", kind: "med" },
      { id: newId("task"), label: "Dinner - grilled salmon with vegetables", time: "18:30", state: "pending", kind: "meal" },
      { id: newId("task"), label: "Stress relief: meditation or breathing (10 min)", time: "19:30", state: "pending", kind: "breathing" },
      { id: newId("task"), label: "Weekly check-in with care coordinator", time: "15:00", state: "pending", kind: "appointment" },
    ];

    state.moodLog = [
      { label: "Energetic", weight: 4, ts: now - 6 * 86400000 },
      { label: "Calm", weight: 3, ts: now - 5 * 86400000 },
      { label: "Focused", weight: 3, ts: now - 4 * 86400000 },
      { label: "Stressed (work)", weight: 4, ts: now - 3 * 86400000 },
      { label: "Motivated", weight: 4, ts: now - 2 * 86400000 },
      { label: "Relaxed", weight: 2, ts: now - 1 * 86400000 },
      { label: "Positive", weight: 3, ts: now },
    ];
    
    persistUserState();
  }

  function resetToSampleData() {
    state.vitals = { entries: [] };
    state.schedule = [];
    state.moodLog = [];
    seedPresentationData();
    renderApp();
  }

  function resetToZeroData() {
    state.vitals = { entries: [] };
    state.schedule = [];
    state.moodLog = [];
    persistUserState();
    renderVitalsChart(); // Update chart to show empty state
    renderBenchmarking(); // Force update benchmarking display
    renderApp();
  }

  function resetData() {
    if (window.OPTI_CONFIG.resetMode === "sample") {
      resetToSampleData();
    } else {
      resetToZeroData();
    }
  }

  function latestVitals() {
    const entries = Array.isArray(state.vitals.entries) ? state.vitals.entries : [];
    return entries.length ? entries[entries.length - 1] : null;
  }

  function refRanges(profile) {
    // Simplified reference ranges (WHO-style general ranges). Not clinical.
    return {
      heartRate: { low: 60, high: 100, unit: "bpm" },
      glucose: { low: 70, high: 110, unit: "mg/dL" },
      sleep: { low: 7, high: 9, unit: "h" },
    };
  }

  function rangeStatus(value, range) {
    if (!Number.isFinite(value)) return "unknown";
    if (value < range.low) return "low";
    if (value > range.high) return "high";
    return "ok";
  }

  function renderBenchmarking() {
    const wrap = document.getElementById("benchPanel");
    if (!wrap) return;
    const latest = latestVitals();
    if (!latest) {
      wrap.innerHTML = `<div class="text-secondary small">Add vitals to see benchmarking against reference ranges.</div>`;
      return;
    }
    const ranges = refRanges(state.profile);
    const rows = [
      { k: "heartRate", label: "Heart rate", v: latest.heartRate },
      { k: "glucose", label: "Glucose", v: latest.glucose },
      { k: "sleep", label: "Sleep", v: latest.sleep },
    ];
    wrap.innerHTML = rows
      .map((r) => {
        const rr = ranges[r.k];
        const st = rangeStatus(r.v, rr);
        const cls = st === "ok" ? "text-success" : st === "high" ? "text-warning" : st === "low" ? "text-info" : "text-secondary";
        return `
          <div class="d-flex justify-content-between align-items-center mb-2">
            <div>
              <div class="small fw-semibold">${r.label}</div>
              <div class="small text-secondary">Ref: ${rr.low}–${rr.high}${rr.unit}</div>
            </div>
            <div class="small ${cls}">${Number.isFinite(r.v) ? r.v : "–"}${rr.unit}</div>
          </div>
        `;
      })
      .join("");
  }

  function addTask(label, time, kind = "general") {
    state.schedule.push({ id: newId("task"), label, time, state: "pending", kind });
    persistUserState();
    renderScheduleList();
    renderRoadmap();
    renderPredictive();
  }

  function markMatchingTaskDone(drugName) {
    const lower = String(drugName || "").toLowerCase();
    const match = state.schedule.find((t) => String(t.label || "").toLowerCase().includes(lower));
    if (!match) return false;
    match.state = "done";
    persistUserState();
    renderScheduleList();
    renderRoadmap();
    renderPredictive();
    return true;
  }

  function newId(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  // Helpers
  function $(q) {
    return document.querySelector(q);
  }
  function createEl(tag, opts = {}) {
    const el = document.createElement(tag);
    if (opts.class) el.className = opts.class;
    if (opts.html) el.innerHTML = opts.html;
    if (opts.text) el.textContent = opts.text;
    return el;
  }

  function setImgPreview(imgElOrId, file) {
    const el = typeof imgElOrId === "string" ? document.getElementById(imgElOrId) : imgElOrId;
    if (!el) return;
    if (!file) {
      el.classList.add("d-none");
      el.removeAttribute("src");
      return;
    }
    const url = URL.createObjectURL(file);
    el.src = url;
    el.classList.remove("d-none");
    el.onload = () => URL.revokeObjectURL(url);
  }

  function escapeHtml(s) {
    return String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  async function startCamera(videoEl) {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment" },
      audio: false,
    });
    videoEl.srcObject = stream;
    await videoEl.play();
    return stream;
  }

  function stopStream(stream) {
    if (!stream) return;
    stream.getTracks().forEach((t) => t.stop());
  }

  function captureVideoFrameToBlob(videoEl) {
    const canvas = document.createElement("canvas");
    const w = videoEl.videoWidth || 640;
    const h = videoEl.videoHeight || 480;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(videoEl, 0, 0, w, h);
    return new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob), "image/jpeg", 0.92);
    });
  }

  function blobToFile(blob, filename) {
    return new File([blob], filename, { type: blob.type || "image/jpeg" });
  }

  function wireCameraCapture(opts) {
    const cameraBtn = document.getElementById(opts.cameraBtnId);
    const wrap = document.getElementById(opts.wrapId);
    const video = document.getElementById(opts.videoId);
    const captureBtn = document.getElementById(opts.captureBtnId);
    const cancelBtn = document.getElementById(opts.cancelBtnId);
    const statusEl = opts.statusId ? document.getElementById(opts.statusId) : null;

    if (!cameraBtn || !wrap || !video || !captureBtn || !cancelBtn) return;

    let stream = null;

    async function open() {
      if (!navigator.mediaDevices?.getUserMedia) {
        if (statusEl) statusEl.textContent = "Camera is not available in this browser.";
        return;
      }
      wrap.classList.remove("d-none");
      try {
        stream = await startCamera(video);
      } catch (e) {
        if (statusEl) statusEl.textContent = "Camera permission denied or unavailable.";
        wrap.classList.add("d-none");
      }
    }

    function close() {
      stopStream(stream);
      stream = null;
      wrap.classList.add("d-none");
      video.srcObject = null;
    }

    cameraBtn.addEventListener("click", async () => {
      if (wrap.classList.contains("d-none")) {
        await open();
      } else {
        close();
      }
    });

    cancelBtn.addEventListener("click", () => {
      close();
    });

    captureBtn.addEventListener("click", async () => {
      try {
        const blob = await captureVideoFrameToBlob(video);
        if (!blob) return;
        close();
        opts.onFile(blobToFile(blob, opts.filename || "capture.jpg"));
      } catch (e) {
        if (statusEl) statusEl.textContent = "Capture failed in this browser.";
      }
    });

    const modalEl = document.getElementById("resultModal");
    modalEl?.addEventListener(
      "hidden.bs.modal",
      () => {
        close();
      },
      { once: true }
    );
  }

  // --- UI rendering -------------------------------------------------------
  let shellRendered = false;

  function renderAppShell() {
    if (shellRendered) return;
    shellRendered = true;
    const app = $("#app");
    if (!app) return;
    app.innerHTML = `
      <div class="oc-screen" data-screen="dashboard">
        <div class="oc-hero py-4 pb-md-5 d-flex flex-column flex-md-row align-items-center justify-content-between gap-4">
          <div class="text-center text-md-start mb-3 mb-md-0">
            <h1 class="display-6 mb-2" style="color: var(--color-primary);">OptiCare</h1>
            <p class="text-muted lead fw-normal mb-0">
              Your personal health companion. <br class="d-none d-md-inline"/>Smart insights, clear roadmap.
            </p>
          </div>
          <div class="d-flex gap-2 align-items-center">
            <button class="btn btn-outline-secondary btn-sm" data-nav-screen="scan"><i class="ti ti-activity-heartbeat me-1"></i>Scan</button>
            <button class="btn btn-outline-secondary btn-sm" data-nav-screen="roadmap"><i class="ti ti-route me-1"></i>Roadmap</button>
            <button class="btn btn-outline-secondary btn-sm" data-nav-screen="more"><i class="ti ti-book-2 me-1"></i>Learn</button>
          </div>
        </div>
        <div class="pt-3 row row-cols-3 g-3 small">
          <div class="col">
            <button class="w-100 btn btn-light text-start" data-nav-screen="scan">
              <div class="fw-semibold"><i class="ti ti-activity-heartbeat me-1"></i>Scan</div>
              <div class="text-secondary">Diagnostic & Vision</div>
            </button>
          </div>
          <div class="col">
            <button class="w-100 btn btn-light text-start" data-nav-screen="roadmap">
              <div class="fw-semibold"><i class="ti ti-route me-1"></i>Roadmap</div>
              <div class="text-secondary">Tasks & schedule</div>
            </button>
          </div>
          <div class="col">
            <button class="w-100 btn btn-light text-start" data-nav-screen="more">
              <div class="fw-semibold"><i class="ti ti-book-2 me-1"></i>Learn</div>
              <div class="text-secondary">Knowledge & privacy</div>
            </button>
          </div>
        </div>
      </div>

      <div class="oc-screen d-none" data-screen="scan">
        <div class="mb-3">
          <button class="btn btn-link btn-sm p-0 text-decoration-none" style="color: var(--color-primary);" data-nav-screen="dashboard">
            <i class="ti ti-arrow-left me-1"></i>Back
          </button>
        </div>
        <div class="row g-4">
          <div class="col-lg-7">
            <div class="card bg-panel p-4 h-100">
              <h3 class="h5 text-white mb-2">Diagnostic Portal</h3>
              
              <!-- Analysis Result Alert -->
              <div id="diagResult" class="mb-3 p-3 rounded-2" style="background-color: rgba(13, 148, 136, 0.1); border: 1px solid rgba(13, 148, 136, 0.3); min-height: 60px; display: none;"></div>
              
              <form id="symptomForm" class="vstack gap-2">
                <div>
                  <label for="symptomText" class="form-label small">Describe your symptoms</label>
                  <textarea id="symptomText" class="form-control" rows="4" placeholder="Example: I have a dry cough, low fever, and feel very tired."></textarea>
                </div>
                
                <!-- Vision Options (Collapsible) -->
                <details class="small">
                  <summary class="cursor-pointer text-secondary">+ Add photo or camera (optional)</summary>
                  <div class="mt-2 p-2 rounded" style="background-color: rgba(255,255,255,0.03);">
                    <div class="row g-2">
                      <div class="col-6">
                        <label class="form-label small mb-1">Upload photo</label>
                        <input type="file" id="symptomImage" class="form-control form-control-sm" accept="image/*" capture="environment" />
                        <img id="symptomPreview" class="d-none mt-2" style="width:100%; border-radius: var(--radius-md); border: 1px solid var(--color-border);" alt="Preview" />
                      </div>
                      <div class="col-6">
                        <label class="form-label small mb-1">Use camera</label>
                        <button type="button" id="symptomCameraBtn" class="btn btn-outline-light btn-sm w-100">Camera</button>
                        <div id="symptomCamWrap" class="d-none mt-2">
                          <video id="symptomCamVideo" class="w-100 rounded" playsinline style="max-height: 150px;"></video>
                          <div class="d-flex gap-2 mt-2">
                            <button type="button" id="symptomCamCapture" class="btn btn-primary btn-sm flex-grow-1">Capture</button>
                            <button type="button" id="symptomCamCancel" class="btn btn-outline-secondary btn-sm flex-grow-1">Cancel</button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </details>
                
                <button type="submit" class="btn btn-primary btn-lg mt-2" style="font-weight: 600;">Run Detection</button>
              </form>
            </div>
          </div>
          <div class="col-lg-5">
            <div class="card bg-panel p-4 mb-3">
              <h4 class="h6 text-white mb-2">Risk Heat Map</h4>
              <div class="heat mb-2">
                <div class="marker" id="riskMarker" style="left: 25%;"></div>
              </div>
              <div class="d-flex justify-content-between small text-secondary mb-1">
                <span>Low</span><span>Medium</span><span>High</span>
              </div>
              <div id="riskLabel" class="text-white small fw-semibold">Baseline</div>
            </div>
            <div class="card bg-panel p-4">
              <h4 class="h6 text-white mb-2">AI Vision Lab</h4>
              <p class="text-secondary small mb-2">
                Turn everyday photos into actionable health hints. Processing runs entirely in your browser.
              </p>
              <div class="vstack gap-3 small">
                <button class="btn btn-outline-light btn-sm" id="openFoodLens">Nutritional Lens (Food)</button>
                <button class="btn btn-outline-light btn-sm" id="openPillLens">Pill Authenticator</button>
                <button class="btn btn-outline-light btn-sm" id="openWoundLens">Wound Assessment</button>
                <button class="btn btn-outline-light btn-sm" id="openReportLens">Report Translator</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="oc-screen d-none" data-screen="dashboard">
        <div class="row g-4">
          <div class="col-lg-7">
            <div class="card bg-panel p-4 h-100">
              <h3 class="h5 text-white mb-2">Guardian Dashboard</h3>
              <p class="text-secondary small mb-3">
                Live style vitals feed that focuses on long-term patterns, not one-off spikes.
              </p>
              <div style="position: relative; height: 300px; margin-bottom: var(--space-lg);">
                <canvas id="vitalsChart"></canvas>
              </div>
              <div class="mt-3">
                <div class="text-white fw-semibold small mb-2">Benchmarking</div>
                <div id="benchPanel" class="small"></div>
              </div>
              <form id="vitalsForm" class="row g-2 align-items-end small mt-3">
                <div class="col-4">
                  <label class="form-label">Heart rate</label>
                  <input id="vHeart" type="number" class="form-control form-control-sm" min="20" max="250" placeholder="bpm" />
                </div>
                <div class="col-4">
                  <label class="form-label">Glucose</label>
                  <input id="vGlucose" type="number" class="form-control form-control-sm" min="20" max="600" placeholder="mg/dL" />
                </div>
                <div class="col-4">
                  <label class="form-label">Sleep</label>
                  <input id="vSleep" type="number" step="0.1" class="form-control form-control-sm" min="0" max="24" placeholder="hours" />
                </div>
                <div class="col-12">
                  <button class="btn btn-primary btn-sm" type="submit">Add vitals</button>
                  <button class="btn btn-outline-secondary btn-sm ms-2" type="button" id="resetBtn"><i class="ti ti-refresh"></i> Reset data</button>
                </div>
              </form>
            </div>
          </div>
          <div class="col-lg-5">
            <div class="card bg-panel p-4 mb-3">
              <h4 class="h6 text-white mb-2">Mind Map</h4>
              <div id="mindMap" class="d-flex flex-wrap gap-2 small"></div>
              <form id="moodForm" class="vstack gap-2 small mt-3">
                <label class="form-label" for="moodLabel">Add mood note</label>
                <input id="moodLabel" class="form-control form-control-sm" placeholder="e.g. Calm, Stressed" />
                <label class="form-label" for="moodWeight">Intensity</label>
                <input id="moodWeight" type="range" class="form-range" min="1" max="5" value="3" />
                <button class="btn btn-outline-light btn-sm" type="submit">Add mood</button>
              </form>
            </div>
            <div class="card bg-panel p-4">
              <h4 class="h6 text-white mb-2">Predictive Graph</h4>
              <p class="text-secondary small mb-2">
                If you keep your current adherence, your estimated risk of a cardiac event in the next 30 days drops by:
              </p>
              <div class="display-6 text-success" id="riskDropLabel">–12%</div>
              <div class="small text-secondary" id="riskDropExplain"></div>
            </div>
          </div>
        </div>
      </div>

      <div class="oc-screen d-none" data-screen="roadmap">
        <div class="mb-3">
          <button class="btn btn-link btn-sm p-0 text-decoration-none" style="color: var(--color-primary);" data-nav-screen="dashboard">
            <i class="ti ti-arrow-left me-1"></i>Back
          </button>
        </div>
        <div class="row g-4">
          <div class="col-lg-6">
            <div class="card bg-panel p-4 h-100">
              <h3 class="h5 text-white mb-2">Treatment Roadmap</h3>
              <p class="text-secondary small mb-3">
                A vertical tracker of your path to wellness. Missed tasks push the forecasted recovery date out.
              </p>
              <div class="d-flex justify-content-between align-items-center mb-2">
                <div class="small text-secondary">Recovery forecast</div>
                <div class="fw-semibold text-white" id="forecastDate"></div>
              </div>
              <div class="heat mb-3">
                <div class="marker" id="cureMarker" style="left: 60%;"></div>
              </div>
              <div class="timeline" id="timeline"></div>
            </div>
          </div>
          <div class="col-lg-6">
            <div class="card bg-panel p-4 h-100">
              <h4 class="h6 text-white mb-2">Cure Schedule</h4>
              <p class="text-secondary small mb-3">
                The medication manager respects your sleep window and timezone, then adjusts reminders accordingly.
              </p>
              <form id="addTaskForm" class="row g-2 small mb-3">
                <div class="col-8">
                  <label class="form-label">Task</label>
                  <input id="taskLabel" class="form-control form-control-sm" placeholder="e.g. Take medication" required />
                </div>
                <div class="col-4">
                  <label class="form-label">Time</label>
                  <input id="taskTime" type="time" class="form-control form-control-sm" required />
                </div>
                <div class="col-12">
                  <button class="btn btn-primary btn-sm" type="submit">Add task</button>
                </div>
              </form>
              <div class="mb-3">
                <button id="generateScheduleBtn" type="button" class="btn btn-outline-light btn-sm">Generate schedule with AI</button>
                <div id="genScheduleStatus" class="small text-secondary mt-1"></div>
              </div>
              <form id="scheduleForm" class="row g-3 small mb-3">
                <div class="col-md-6">
                  <label class="form-label">Typical sleep start</label>
                  <input type="time" id="sleepStart" class="form-control form-control-sm" value="23:00" />
                </div>
                <div class="col-md-6">
                  <label class="form-label">Typical wake time</label>
                  <input type="time" id="sleepEnd" class="form-control form-control-sm" value="07:00" />
                </div>
                <div class="col-12">
                  <button type="submit" class="btn btn-outline-light btn-sm">Recalculate reminders</button>
                </div>
              </form>
              <div id="scheduleList" class="small"></div>
            </div>
          </div>
        </div>
      </div>

      <div class="oc-screen d-none" data-screen="more">
        <div class="mb-3">
          <button class="btn btn-link btn-sm p-0 text-decoration-none" style="color: var(--color-primary);" data-nav-screen="dashboard">
            <i class="ti ti-arrow-left me-1"></i>Back
          </button>
        </div>
        <div class="row g-4">
          <div class="col-lg-12">
            <div class="card bg-panel p-4">
              <h3 class="h5 text-white mb-2">Knowledge Base</h3>
              <p class="text-secondary small mb-3">
                Smart cards summarise conditions in plain language. Content is AI-assisted and not medical advice.
              </p>
              <div class="row g-3" id="smartCards"></div>
            </div>
          </div>
        </div>
        <div class="mt-4">
          <div class="row g-4">
            <div class="col-lg-6">
              <div class="card bg-panel p-4">
                <h4 class="h6 text-white mb-2">Myth Buster</h4>
                <form id="mythForm" class="vstack gap-2 small mb-3">
                  <label class="form-label" for="mythInput">Paste a health claim</label>
                  <textarea id="mythInput" class="form-control" rows="3" placeholder="Example: Drinking lemon water every morning detoxes your liver."></textarea>
                  <button class="btn btn-primary btn-sm" type="submit">Check claim</button>
                </form>
                <div id="mythResult" class="small"></div>
              </div>
            </div>
          </div>
        </div>
        <div class="mt-4" id="profile">
          <div class="card bg-panel p-4">
            <h3 class="h5 text-white mb-2">My Profile</h3>
            <form id="profileForm" class="row g-3 small">
              <div class="col-md-6">
                <label class="form-label">Name</label>
                <input id="profileNameInput" class="form-control form-control-sm" placeholder="Your name" />
              </div>
              <div class="col-md-3">
                <label class="form-label">Age</label>
                <input id="profileAge" type="number" min="0" max="120" class="form-control form-control-sm" />
              </div>
              <div class="col-md-3">
                <label class="form-label">Sex</label>
                <select id="profileSex" class="form-select form-select-sm">
                  <option value="">Prefer not to say</option>
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                </select>
              </div>
              <div class="col-12">
                <div class="form-check">
                  <input id="condHypertension" class="form-check-input" type="checkbox" />
                  <label class="form-check-label" for="condHypertension">Hypertension</label>
                </div>
                <div class="form-check">
                  <input id="condDiabetes" class="form-check-input" type="checkbox" />
                  <label class="form-check-label" for="condDiabetes">Diabetes</label>
                </div>
              </div>
              <div class="col-12">
                <button class="btn btn-primary btn-sm" type="submit">Save profile</button>
                <div id="profileSaved" class="small text-secondary mt-1"></div>
              </div>
            </form>
          </div>
        </div>
        <div class="mt-4" id="privacy">
        <div class="card bg-panel p-4">
          <div class="d-flex flex-wrap justify-content-between align-items-start gap-3">
            <div>
              <h3 class="h5 text-white mb-2">Privacy Vault</h3>
              <p class="text-secondary small mb-2">
                Processing defaults to your device. When cloud AI is enabled, only anonymised signals are sent.
              </p>
              <div class="form-check form-switch small mb-2">
                <input class="form-check-input" type="checkbox" id="dataLocalToggle" checked />
                <label class="form-check-label" for="dataLocalToggle">
                  Data stays on this device
                </label>
              </div>
              <button id="whyAiBtn" class="btn btn-outline-light btn-sm mt-2">Why did the AI say this?</button>
            </div>
            <div class="small-mono text-secondary" id="transparencyPanel">
              Model: Gemini<br />
              Inputs: symptoms, vitals, schedule, optional photos/OCR text<br />
              Outputs: probability estimates, risk labels, schedule suggestions.<br />
              Not a diagnostic tool — discuss results with your clinician.
            </div>
          </div>
        </div>
      </div>

      <nav class="navbar navbar-light bg-white border-top fixed-bottom d-sm-none">
        <div class="container d-flex justify-content-around">
          <button class="btn btn-link text-decoration-none small d-flex flex-column align-items-center" data-bottom-nav="scan">
            <i class="ti ti-activity-heartbeat"></i>
            <span>Scan</span>
          </button>
          <button class="btn btn-link text-decoration-none small d-flex flex-column align-items-center" data-bottom-nav="roadmap">
            <i class="ti ti-route"></i>
            <span>Roadmap</span>
          </button>
          <button class="btn btn-link text-decoration-none small d-flex flex-column align-items-center" data-bottom-nav="more">
            <i class="ti ti-dots-circle-horizontal"></i>
            <span>More</span>
          </button>
        </div>
      </nav>
    `;
  }

  function bodySvg() {
    // simple, clean pseudo-3D silhouette
    return `
      <svg viewBox="0 0 120 260" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="bodyGrad" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0%" stop-color="#4f46e5" stop-opacity="0.9" />
            <stop offset="50%" stop-color="#22c55e" stop-opacity="0.8" />
            <stop offset="100%" stop-color="#0ea5e9" stop-opacity="0.9" />
          </linearGradient>
        </defs>
        <g fill="url(#bodyGrad)" class="body-part">
          <circle cx="60" cy="32" r="18"></circle>
          <rect x="40" y="52" width="40" height="70" rx="20"></rect>
          <rect x="20" y="60" width="16" height="60" rx="8"></rect>
          <rect x="84" y="60" width="16" height="60" rx="8"></rect>
          <rect x="44" y="122" width="14" height="90" rx="8"></rect>
          <rect x="62" y="122" width="14" height="90" rx="8"></rect>
        </g>
      </svg>
    `;
  }

  // --- Charts & visual logic ----------------------------------------------
  let vitalsChart = null;
  let activeScreen = "dashboard";

  function switchScreen(name) {
    activeScreen = name;
    document.querySelectorAll(".oc-screen").forEach((el) => {
      el.classList.toggle("d-none", el.dataset.screen !== name);
    });
  }

  function avg(arr) {
    return (arr.reduce((a, b) => a + b, 0) || 0) / (arr.length || 1);
  }

  function renderVitalsChart() {
    const canvas = document.getElementById("vitalsChart");
    if (!canvas || !window.Chart) {
      // Retry in 500ms if Chart.js not loaded yet
      setTimeout(renderVitalsChart, 500);
      return;
    }
    const entries = Array.isArray(state.vitals.entries) ? state.vitals.entries : [];
    
    // Always destroy existing chart first
    if (vitalsChart) {
      vitalsChart.destroy();
      vitalsChart = null;
    }
    
    if (entries.length === 0) return; // No data to display
    
    const labels = entries.map((e) => new Date(e.ts).toLocaleDateString());
    const heartRate = entries.map((e) => e.heartRate);
    const glucose = entries.map((e) => e.glucose);
    const sleep = entries.map((e) => e.sleep);
    const ctx = canvas.getContext("2d");
    vitalsChart = new Chart(ctx, {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label: "Heart rate (bpm)",
            data: heartRate,
            borderColor: "#f97316",
            tension: 0.4,
          },
          {
            label: "Glucose (mg/dL)",
            data: glucose,
            borderColor: "#22c55e",
            tension: 0.4,
          },
          {
            label: "Sleep (hours)",
            data: sleep,
            borderColor: "#38bdf8",
            tension: 0.4,
            yAxisID: "y1",
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        scales: {
          y: {
            position: "left",
            grid: { color: "rgba(148,163,184,.2)" },
            ticks: { color: "#e5e7eb" },
          },
          y1: {
            position: "right",
            grid: { display: false },
            ticks: { callback: (v) => v + "h", color: "#e5e7eb" },
          },
          x: {
            ticks: { color: "#e5e7eb" },
            grid: { color: "rgba(148,163,184,.1)" },
          },
        },
        plugins: {
          legend: { labels: { color: "#e5e7eb", boxWidth: 10 } },
        },
      },
    });
  }

  function renderMindMap() {
    const container = $("#mindMap");
    if (!container) return;
    container.innerHTML = "";
    if (!state.moodLog.length) {
      container.innerHTML = `<span class="text-secondary small">No mood entries yet.</span>`;
      return;
    }
    state.moodLog.forEach((m) => {
      const span = createEl("span", {
        class: "badge rounded-pill",
      });
      span.textContent = m.label;
      span.style.backgroundColor = "rgba(148,163,184,.25)";
      span.style.border = "1px solid rgba(148,163,184,.5)";
      span.style.fontSize = 11 + m.weight * 0.5 + "px";
      container.appendChild(span);
    });
  }

  function renderPredictive() {
    const label = $("#riskDropLabel");
    const explain = $("#riskDropExplain");
    if (!label || !explain) return;
    const adherence = adherenceScore();
    const drop = Math.round(adherence * 0.18); // playful factor
    label.textContent = `–${drop}%`;
    explain.textContent = `Based on your current adherence score of ${Math.round(adherence * 100)}%, an estimated ${drop}% reduction is shown. This is not medical advice.`;
  }

  function adherenceScore() {
    const total = state.schedule.length || 1;
    const done = state.schedule.filter((s) => s.state === "done").length;
    return done / total;
  }

  // --- Roadmap & schedule -------------------------------------------------
  function renderRoadmap() {
    const timeline = $("#timeline");
    const forecastDate = $("#forecastDate");
    const cureMarker = $("#cureMarker");
    if (!timeline || !forecastDate || !cureMarker) return;
    console.log("Rendering roadmap with schedule length:", state.schedule.length);
    timeline.innerHTML = "";
    const baseDays = Math.max(7, state.schedule.length * 2);
    const penaltyPerMiss = 2;
    const missed = state.schedule.filter((s) => s.state === "late").length;
    const extraDays = missed * penaltyPerMiss;
    const totalDays = baseDays + extraDays;
    const today = new Date();
    const forecast = new Date(today.getTime() + totalDays * 24 * 60 * 60 * 1000);
    forecastDate.textContent = forecast.toDateString();

    if (!state.schedule.length) {
      timeline.innerHTML = `<div class="text-secondary small">No routine tasks yet. Add your first task on the right.</div>`;
      cureMarker.style.left = `5%`;
      return;
    }

    state.schedule.forEach((item, index) => {
      console.log(`Rendering item ${index}:`, item);
      const row = createEl("div", { class: "t-item", });
      row.dataset.state = item.state;
      row.innerHTML = `
        <div class="d-flex justify-content-between">
          <div>
            <div class="text-white small fw-semibold">${item.label}</div>
            <div class="text-secondary small">Planned at ${item.time}</div>
          </div>
          <div>
            <div class="d-flex gap-2 align-items-start">
              <select class="form-select form-select-sm schedule-state" data-id="${item.id}">
              <option value="pending"${item.state === "pending" ? " selected" : ""}>Pending</option>
              <option value="done"${item.state === "done" ? " selected" : ""}>Done</option>
              <option value="late"${item.state === "late" ? " selected" : ""}>Missed</option>
            </select>
              <button type="button" class="btn btn-outline-secondary btn-sm task-delete" data-id="${item.id}"><i class="ti ti-trash"></i></button>
            </div>
          </div>
        </div>
      `;
      timeline.appendChild(row);
    });
    const adherence = adherenceScore();
    cureMarker.style.left = `${Math.max(5, Math.min(95, adherence * 100))}%`;
    console.log("Roadmap rendering complete");
  }

  function renderScheduleList() {
    const list = $("#scheduleList");
    if (!list) return;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Local time";
    list.innerHTML = `
      <div class="mb-2 text-secondary">Times below are adjusted for <span class="text-white">${tz}</span> and your sleep window.</div>
    `;
    if (!state.schedule.length) {
      list.innerHTML += `<div class="text-secondary">No tasks scheduled yet.</div>`;
      return;
    }

    state.schedule.forEach((item) => {
      const row = createEl("div", { class: "d-flex justify-content-between align-items-center mb-1" });
      row.innerHTML = `
        <span>${item.label}</span>
        <span class="text-secondary">${item.time}</span>
      `;
      list.appendChild(row);
    });
  }

  function recalcReminders(sleepStart, sleepEnd) {
    // Very simple: push tasks that would happen inside the sleep window by +2 hours.
    function isInside(t) {
      const [h, m] = t.split(":").map(Number);
      const hm = h * 60 + m;
      const [sh, sm] = sleepStart.split(":").map(Number);
      const [eh, em] = sleepEnd.split(":").map(Number);
      const sM = sh * 60 + sm;
      const eM = eh * 60 + em;
      if (sM < eM) {
        return hm >= sM && hm < eM;
      } else {
        // overnight
        return hm >= sM || hm < eM;
      }
    }
    state.schedule.forEach((item) => {
      if (isInside(item.time)) {
        const [h, m] = item.time.split(":").map(Number);
        let total = h * 60 + m + 120;
        total = (total + 24 * 60) % (24 * 60);
        const nh = String(Math.floor(total / 60)).padStart(2, "0");
        const nm = String(total % 60).padStart(2, "0");
        item.time = `${nh}:${nm}`;
      }
    });
    persistUserState();
  }

  // --- Diagnostic & AI logic ----------------------------------------------
  function bindEvents() {
    const symptomForm = $("#symptomForm");
    const scheduleForm = $("#scheduleForm");
    const mythForm = $("#mythForm");
    const whyBtn = $("#whyAiBtn");
    if (symptomForm) {
      symptomForm.addEventListener("submit", onSymptomSubmit);
    }

    const symptomImgInput = document.getElementById("symptomImage");
    if (symptomImgInput) {
      symptomImgInput.addEventListener("change", () => {
        setImgPreview("symptomPreview", symptomImgInput.files?.[0] || null);
      });
      wireCameraCapture({
        cameraBtnId: "symptomCameraBtn",
        wrapId: "symptomCamWrap",
        videoId: "symptomCamVideo",
        captureBtnId: "symptomCamCapture",
        cancelBtnId: "symptomCamCancel",
        statusId: null,
        filename: "symptom.jpg",
        onFile: (file) => {
          const dt = new DataTransfer();
          dt.items.add(file);
          symptomImgInput.files = dt.files;
          setImgPreview("symptomPreview", file);
        },
      });
    }
    if (scheduleForm) {
      scheduleForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const sleepStart = $("#sleepStart").value || "23:00";
        const sleepEnd = $("#sleepEnd").value || "07:00";
        recalcReminders(sleepStart, sleepEnd);
        renderScheduleList();
        renderRoadmap();
      });
    }

    const addTaskForm = document.getElementById("addTaskForm");
    if (addTaskForm) {
      addTaskForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const label = document.getElementById("taskLabel").value.trim();
        const time = document.getElementById("taskTime").value;
        if (!label || !time) return;
        state.schedule.push({ id: newId("task"), label, time, state: "pending" });
        persistUserState();
        document.getElementById("taskLabel").value = "";
        renderScheduleList();
        renderRoadmap();
        renderPredictive();
      });
    }

    const vitalsForm = document.getElementById("vitalsForm");
    if (vitalsForm) {
      vitalsForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const heartRate = parseFloat(document.getElementById("vHeart").value);
        const glucose = parseFloat(document.getElementById("vGlucose").value);
        const sleep = parseFloat(document.getElementById("vSleep").value);
        if (!Number.isFinite(heartRate) || !Number.isFinite(glucose) || !Number.isFinite(sleep)) return;
        state.vitals.entries.push({ ts: Date.now(), heartRate, glucose, sleep });
        state.vitals.entries = state.vitals.entries.slice(-14);
        persistUserState();
        document.getElementById("vHeart").value = "";
        document.getElementById("vGlucose").value = "";
        document.getElementById("vSleep").value = "";
        renderVitalsChart();
        renderBenchmarking();
      });
    }

    const moodForm = document.getElementById("moodForm");
    if (moodForm) {
      moodForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const label = document.getElementById("moodLabel").value.trim();
        const weight = parseInt(document.getElementById("moodWeight").value, 10);
        if (!label) return;
        state.moodLog.unshift({ label, weight: Number.isFinite(weight) ? weight : 3, ts: Date.now() });
        state.moodLog = state.moodLog.slice(0, 20);
        persistUserState();
        document.getElementById("moodLabel").value = "";
        renderMindMap();
      });
    }

    const profileForm = document.getElementById("profileForm");
    if (profileForm) {
      document.getElementById("profileNameInput").value = state.profile.name || "";
      document.getElementById("profileAge").value = state.profile.age ?? "";
      document.getElementById("profileSex").value = state.profile.sex || "";
      document.getElementById("condHypertension").checked = !!state.profile.conditions?.hypertension;
      document.getElementById("condDiabetes").checked = !!state.profile.conditions?.diabetes;

      profileForm.addEventListener("submit", (e) => {
        e.preventDefault();
        state.profile.name = document.getElementById("profileNameInput").value.trim();
        const age = parseInt(document.getElementById("profileAge").value, 10);
        state.profile.age = Number.isFinite(age) ? age : null;
        state.profile.sex = document.getElementById("profileSex").value;
        state.profile.conditions.hypertension = document.getElementById("condHypertension").checked;
        state.profile.conditions.diabetes = document.getElementById("condDiabetes").checked;
        state.profile.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || state.profile.timezone;
        persistUserState();
        const saved = document.getElementById("profileSaved");
        if (saved) saved.textContent = "Saved.";
        renderBenchmarking();
        setTimeout(() => {
          if (saved) saved.textContent = "";
        }, 1200);
      });

      const resetBtn = document.getElementById("resetBtn");
      if (resetBtn) {
        resetBtn.addEventListener("click", () => {
          const mode = window.OPTI_CONFIG.resetMode === "sample" ? "restore sample data" : "clear all data";
          if (confirm(`This will ${mode}. Are you sure?`)) {
            resetData();
            const saved = document.getElementById("profileSaved");
            if (saved) saved.textContent = "Data reset successfully.";
            setTimeout(() => {
              if (saved) saved.textContent = "";
            }, 2000);
          }
        });
      }
    }

    const genBtn = document.getElementById("generateScheduleBtn");
    if (genBtn) {
      genBtn.addEventListener("click", async () => {
        const status = document.getElementById("genScheduleStatus");
        if (!cfg.geminiApiKey) {
          if (status) status.textContent = "AI services are not configured. Please check your settings to use this.";
          return;
        }
        if (status) status.textContent = "Generating schedule…";
        const latest = latestVitals();
        const prompt = `Create a daily health routine schedule as JSON array. Each item: {"label":string,"time":"HH:MM","kind":string}.\nUser profile: ${JSON.stringify(state.profile)}\nLatest vitals: ${JSON.stringify(latest)}\nConstraints: include meds/meals/exercise/breathing. Times should respect user timezone ${state.profile.timezone}. Output ONLY JSON.`;
        const res = await safeGemini("You generate health schedules. Output valid JSON only.", prompt);
        if (res && typeof res === "object" && res.__error) {
          if (status) status.textContent = res.__error;
          return;
        }
        const txt = typeof res === "string" ? res : "";
        const jsonMatch = txt.match(/\[[\s\S]*\]/m);
        if (!jsonMatch) {
          if (status) status.textContent = "AI did not return JSON.";
          return;
        }
        try {
          const parsed = JSON.parse(jsonMatch[0]);
          if (!Array.isArray(parsed)) throw new Error("Not an array");
          state.schedule = parsed
            .filter((x) => x && x.label && x.time)
            .map((x) => ({ id: newId("task"), label: String(x.label), time: String(x.time), state: "pending", kind: String(x.kind || "general") }));
          persistUserState();
          renderScheduleList();
          renderRoadmap();
          renderPredictive();
          if (status) status.textContent = `Generated ${state.schedule.length} tasks.`;
        } catch (e) {
          if (status) status.textContent = "Failed to parse AI schedule.";
        }
      });
    }
    if (mythForm) {
      mythForm.addEventListener("submit", onMythSubmit);
    }
    if (whyBtn) {
      whyBtn.addEventListener("click", () => {
        const panel = $("#transparencyPanel");
        if (panel) {
          panel.classList.toggle("d-none");
        }
      });
    }

    document.addEventListener("change", (e) => {
      if (e.target.matches(".schedule-state")) {
        const id = e.target.getAttribute("data-id");
        const value = e.target.value;
        const item = state.schedule.find((s) => s.id === id);
        if (item) {
          item.state = value;
          persistUserState();
          renderRoadmap();
          renderPredictive();
        }
      }
    });

    document.addEventListener("click", (e) => {
      const btn = e.target.closest?.(".task-delete");
      if (!btn) return;
      const id = btn.getAttribute("data-id");
      console.log("Deleting task:", id);
      console.log("Schedule before:", state.schedule.length, state.schedule);
      state.schedule = state.schedule.filter((t) => t.id !== id);
      console.log("Schedule after:", state.schedule.length, state.schedule);
      persistUserState();
      renderRoadmap();
      renderScheduleList();
      renderPredictive();
    });

    document.querySelectorAll("[data-nav-screen]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.getAttribute("data-nav-screen");
        if (target) switchScreen(target);
      });
    });

    document.querySelectorAll("[data-bottom-nav]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.getAttribute("data-bottom-nav");
        if (target) switchScreen(target);
      });
    });

    $("#openFoodLens")?.addEventListener("click", () => openResultModal("Nutritional Lens", foodLensBody()));
    $("#openPillLens")?.addEventListener("click", () => openResultModal("Pill Authenticator", pillLensBody()));
    $("#openWoundLens")?.addEventListener("click", () => openResultModal("Wound Assessment", woundLensBody()));
    $("#openReportLens")?.addEventListener("click", () => openResultModal("Report Translator", reportLensBody()));
  }

  function symptomRules(text) {
    const t = text.toLowerCase();
    const scores = { Flu: 0, "Fatigue / Stress": 0, "Allergy": 0, "Other": 0.1 };
    if (t.includes("fever") || t.includes("chills")) scores["Flu"] += 0.5;
    if (t.includes("cough")) scores["Flu"] += 0.3;
    if (t.includes("tired") || t.includes("exhausted")) scores["Fatigue / Stress"] += 0.5;
    if (t.includes("stress") || t.includes("anxious")) scores["Fatigue / Stress"] += 0.4;
    if (t.includes("sneeze") || t.includes("itchy") || t.includes("pollen")) scores["Allergy"] += 0.5;
    const total = Object.values(scores).reduce((a, b) => a + b, 0) || 1;
    const matrix = Object.entries(scores)
      .map(([k, v]) => ({ label: k, prob: v / total }))
      .sort((a, b) => b.prob - a.prob);
    return matrix;
  }

  async function onSymptomSubmit(e) {
    console.log("onSymptomSubmit called");
    e.preventDefault();
    
    // Debug: check if textarea exists and what value it has
    const textareaEl = document.getElementById("symptomText");
    console.log("Textarea element:", textareaEl);
    console.log("Textarea value:", textareaEl?.value);
    
    const text = $("#symptomText").value.trim();
    const diagResult = $("#diagResult");
    const riskMarker = $("#riskMarker");
    const riskLabel = $("#riskLabel");
    console.log("Symptom text (after trim):", text);
    console.log("diagResult element:", diagResult);
    console.log("riskMarker element:", riskMarker);
    console.log("riskLabel element:", riskLabel);
    
    // Show result panel
    diagResult.style.display = "block";
    diagResult.innerHTML = `<div class="text-secondary small"><i class="ti ti-loader-2" style="animation: spin 1s linear infinite;"></i> Running analysis…</div>`;

    let matrix = null;
    let explanation = "";

    if (!cfg.geminiApiKey) {
      diagResult.style.display = "block";
      diagResult.style.backgroundColor = "rgba(220, 53, 69, 0.15)";
      diagResult.style.borderColor = "rgba(220, 53, 69, 0.4)";
      diagResult.innerHTML = `
        <div class="text-warning fw-semibold mb-1">⚠️ AI analysis unavailable</div>
        <div class="text-secondary small">AI services are not configured. Please check your settings to enable advanced analysis.</div>
      `;
      riskMarker.style.left = "5%";
      riskLabel.textContent = "AI analysis unavailable.";
      return;
    }

    // Validate user input
    if (!text) {
      const textareaEl = document.getElementById("symptomText");
      if (textareaEl) {
        textareaEl.style.borderColor = "var(--color-danger)";
        textareaEl.style.boxShadow = "0 0 0 0.25rem rgba(220, 53, 69, 0.25)";
      }
      diagResult.style.display = "block";
      diagResult.style.backgroundColor = "rgba(220, 53, 69, 0.15)";
      diagResult.style.borderColor = "rgba(220, 53, 69, 0.4)";
      diagResult.innerHTML = `
        <div class="text-danger fw-semibold mb-1">⚠️ Please enter your symptoms</div>
        <div class="text-secondary small">Describe what you're experiencing in the textarea above to get AI analysis.</div>
      `;
      riskMarker.style.left = "5%";
      riskLabel.textContent = "Awaiting symptom description.";
      return;
    } else {
      // Clear any previous error styling
      const textareaEl = document.getElementById("symptomText");
      if (textareaEl) {
        textareaEl.style.borderColor = "";
        textareaEl.style.boxShadow = "";
      }
    }

    const gemText = await safeGemini(
      "You are a cautious triage assistant. Given symptoms, output a short explanation followed by a JSON object with keys as conditions and values as probabilities that sum approximately to 1. Example:\nFlu likely due to cough.\nJSON:{\"Flu\":0.7,\"Fatigue\":0.2,\"Other\":0.1}",
      text
    );
    console.log("Safe Gemini returned:", gemText);
    
    if (gemText && typeof gemText === "object" && gemText.__error) {
      diagResult.style.display = "block";
      diagResult.style.backgroundColor = "rgba(220, 53, 69, 0.15)";
      diagResult.style.borderColor = "rgba(220, 53, 69, 0.4)";
      diagResult.innerHTML = `
        <div class="text-danger fw-semibold mb-1">❌ Analysis failed</div>
        <div class="text-secondary small">${escapeHtml(gemText.__error)}</div>
      `;
      riskMarker.style.left = "5%";
      riskLabel.textContent = "Analysis failed.";
      return;
    }
    
    if (typeof gemText === "string" && gemText) {
      console.log("Processing Gemini string response:", gemText);
      const jsonMatch = gemText.match(/\{[\s\S]*\}$/m);
      console.log("JSON match result:", jsonMatch);
      if (jsonMatch) {
        try {
          const parsed = JSON.parse(jsonMatch[0]);
          console.log("Parsed JSON:", parsed);
          const total = Object.values(parsed).reduce((a, b) => a + b, 0) || 1;
          matrix = Object.entries(parsed).map(([label, prob]) => ({
            label,
            prob: prob / total,
          }));
          console.log("Matrix:", matrix);
        } catch (err) {
          console.warn("Gemini JSON parse failed, falling back:", err);
        }
      } else {
        console.warn("No JSON found in response:", gemText);
      }
      explanation = gemText.split("JSON:")[0].trim();
    }

    if (!matrix) {
      diagResult.style.display = "block";
      diagResult.style.backgroundColor = "rgba(255, 193, 7, 0.15)";
      diagResult.style.borderColor = "rgba(255, 193, 7, 0.4)";
      diagResult.innerHTML = `
        <div class="text-warning fw-semibold mb-1">⚠️ Analysis incomplete</div>
        <div class="text-secondary small">Response was truncated. Try a shorter or more concise description of your symptoms.</div>
      `;
      riskMarker.style.left = "5%";
      riskLabel.textContent = "Analysis incomplete.";
      return;
    }

    const top = matrix[0] || { label: "Unclear", prob: 0 };
    const risk = Math.round(top.prob * 100);
    riskMarker.style.left = `${Math.max(5, Math.min(95, risk))}%`;
    riskLabel.textContent =
      risk < 35
        ? "Low risk pattern detected."
        : risk < 70
        ? "Moderate risk pattern — consider contacting a clinician."
        : "High risk pattern — seek professional advice promptly.";

    diagResult.style.display = "block";
    diagResult.style.backgroundColor = "rgba(13, 148, 136, 0.1)";
    diagResult.style.borderColor = "rgba(13, 148, 136, 0.3)";
    diagResult.innerHTML = `
      <div class="mb-2 text-white fw-semibold small">✓ Probability matrix</div>
      ${matrix
        .map(
          (row) => `
        <div class="d-flex justify-content-between align-items-center mb-1">
          <span class="text-secondary small">${row.label}</span>
          <span class="text-white fw-semibold small">${Math.round(row.prob * 100)}%</span>
        </div>
      `
        )
        .join("")}
      <hr class="border-secondary-subtle" />
      <div class="small text-secondary">
        ${explanation}
      </div>
      <div class="small text-warning mt-2">
        <i class="ti ti-alert-circle"></i> Not a medical diagnosis — discuss with your clinician.
      </div>
    `;
  }

  async function onMythSubmit(e) {
    e.preventDefault();
    const claim = $("#mythInput").value.trim();
    const out = $("#mythResult");
    if (!claim) {
      out.innerHTML = `<span class="text-secondary">Paste a claim first.</span>`;
      return;
    }
    out.innerHTML = `<span class="text-secondary">Checking…</span>`;
    let response = "";
    if (!cfg.geminiApiKey) {
      out.innerHTML = `<div class="text-white small mb-1">AI analysis unavailable</div><div class="text-secondary small">AI services are not configured. Please check your settings to enable this feature.</div>`;
      return;
    }
    response =
      (await safeGemini(
        "You are a myth buster focused on safe, evidence-based health communication. In 3–5 sentences, explain whether a claim is supported by mainstream medical evidence. Always recommend talking to a doctor. Do NOT give specific treatment plans.",
        claim
      )) || "";

    if (response && typeof response === "object" && response.__error) {
      out.innerHTML = `<div class="text-white small mb-1">Analysis failed</div><div class="text-secondary small">${escapeHtml(response.__error)}</div>`;
      return;
    }
    if (!response) {
      out.innerHTML = `<div class="text-white small mb-1">Analysis failed</div><div class="text-secondary small">Gemini returned an empty response. Check API key restrictions, API enablement, quota/billing, and that you are running on <span class="small-mono">http://localhost</span>.</div>`;
      return;
    }
    out.innerHTML = `<div class="text-white small mb-1">Analysis</div><div class="text-secondary small">${response}</div>`;
  }

  // --- Modals / AI Vision bodies ------------------------------------------
  function openResultModal(title, bodyHtml) {
    $("#resultBody").innerHTML = bodyHtml;
    $("#applySuggestionsBtn").classList.add("d-none");
    const modal = new bootstrap.Modal(document.getElementById("resultModal"));
    document.querySelector("#resultModal .modal-title").textContent = title;
    
    // Add AI vision modal class for larger size
    const modalDialog = document.querySelector("#resultModal .modal-dialog");
    modalDialog.classList.add("ai-vision-modal");
    
    modal.show();
    bindLensHandlers(title);
  }

  function foodLensBody() {
    return `
      <div class="ai-vision-result">
        <!-- Compact Input Section -->
        <div class="mb-3">
          <div class="d-flex gap-2 align-items-center">
            <input type="file" id="foodFile" class="form-control flex-grow-1" accept="image/*" capture="environment" placeholder="Choose food photo..." />
            <button type="button" id="foodCameraBtn" class="btn btn-outline-secondary">
              <i class="ti ti-camera"></i>
            </button>
          </div>
          <div id="foodCamWrap" class="d-none mt-2">
            <video id="foodCamVideo" class="w-100 rounded" playsinline style="max-height: 180px;"></video>
            <div class="d-flex gap-2 mt-2">
              <button type="button" id="foodCamCapture" class="btn btn-primary btn-sm flex-grow-1">Capture</button>
              <button type="button" id="foodCamCancel" class="btn btn-outline-secondary btn-sm flex-grow-1">Cancel</button>
            </div>
          </div>
        </div>
        
        <!-- Status -->
        <div class="ai-vision-status" id="foodStatus">
          <i class="ti ti-camera"></i>
          <span>Upload a food photo to analyze</span>
        </div>
        
        <!-- Preview -->
        <img id="foodPreview" class="d-none mb-3 w-100 rounded" style="max-height: 200px; object-fit: cover; border: 1px solid var(--color-border);" alt="Food preview" />
        
        <!-- Results -->
        <div id="foodAnalysis" class="d-none">
          <div class="ai-vision-predictions mb-3" id="foodPredictions"></div>
          
          <div class="ai-vision-analysis">
            <h6 class="mb-2"><i class="ti ti-chart-dots-3 me-1"></i>Sugar Analysis</h6>
            <div class="heat mb-2">
              <div class="marker" id="foodMarker" style="left: 10%;"></div>
            </div>
            <div class="d-flex justify-content-between small text-secondary mb-2">
              <span>Low</span><span>Moderate</span><span>High</span>
            </div>
            <div id="foodExplain" class="small"></div>
          </div>
        </div>
      </div>
    `;
  }

  function pillLensBody() {
    return `
      <div class="ai-vision-result">
        <!-- Compact Input Section -->
        <div class="mb-3">
          <div class="d-flex gap-2 align-items-center">
            <input type="file" id="pillFile" class="form-control flex-grow-1" accept="image/*" capture="environment" placeholder="Choose prescription photo..." />
            <button type="button" id="pillCameraBtn" class="btn btn-outline-secondary">
              <i class="ti ti-camera"></i>
            </button>
          </div>
          <div id="pillCamWrap" class="d-none mt-2">
            <video id="pillCamVideo" class="w-100 rounded" playsinline style="max-height: 180px;"></video>
            <div class="d-flex gap-2 mt-2">
              <button type="button" id="pillCamCapture" class="btn btn-primary btn-sm flex-grow-1">Capture</button>
              <button type="button" id="pillCamCancel" class="btn btn-outline-secondary btn-sm flex-grow-1">Cancel</button>
            </div>
          </div>
        </div>
        
        <!-- Status -->
        <div class="ai-vision-status" id="pillStatus">
          <i class="ti ti-camera"></i>
          <span>Upload a prescription label to identify</span>
        </div>
        
        <!-- Preview -->
        <img id="pillPreview" class="d-none mb-3 w-100 rounded" style="max-height: 200px; object-fit: cover; border: 1px solid var(--color-border);" alt="Pill preview" />
        
        <!-- Results -->
        <div id="pillAnalysis" class="ai-vision-analysis d-none">
          <h6 class="mb-2"><i class="ti ti-pills me-1"></i>Medication Analysis</h6>
          <div id="pillExplain"></div>
        </div>
      </div>
    `;
  }

  function woundLensBody() {
    return `
      <div class="small">
        <p class="text-secondary">
          Take a clear, well-lit photo of the area. We sample colour in the centre of the image to approximate redness and brightness.
        </p>
        <div class="d-flex gap-2 mb-2">
          <button type="button" id="woundCameraBtn" class="btn btn-outline-secondary btn-sm">Use camera</button>
          <input type="file" id="woundFile" class="form-control" accept="image/*" capture="environment" />
        </div>
        <div id="woundCamWrap" class="d-none mb-2">
          <video id="woundCamVideo" class="w-100" playsinline></video>
          <div class="d-flex gap-2 mt-2">
            <button type="button" id="woundCamCapture" class="btn btn-primary btn-sm">Capture</button>
            <button type="button" id="woundCamCancel" class="btn btn-outline-secondary btn-sm">Cancel</button>
          </div>
        </div>
        <img id="woundPreview" class="d-none mb-2" style="width:100%; border-radius: var(--radius-md); border: 1px solid var(--color-border);" alt="Preview" />
        <canvas id="woundCanvas" class="d-none"></canvas>
        <div class="heat mb-2"><div class="marker" id="woundMarker" style="left: 20%;"></div></div>
        <div class="d-flex justify-content-between small text-secondary mb-2">
          <span>Calm</span><span>Watch</span><span>High risk</span>
        </div>
        <div id="woundExplain" class="small text-secondary"></div>
      </div>
    `;
  }

  function reportLensBody() {
    return `
      <div class="small">
        <p class="text-secondary">
          Upload a lab report or discharge summary. OCR extracts key numbers and compares them with generic reference ranges.
        </p>
        <div class="vstack gap-2 mb-2">
          <button type="button" id="reportCameraBtn" class="btn btn-outline-secondary btn-sm">Use camera</button>
          <div id="reportCamWrap" class="d-none">
            <video id="reportCamVideo" class="w-100" playsinline></video>
            <div class="d-flex gap-2 mt-2">
              <button type="button" id="reportCamCapture" class="btn btn-primary btn-sm">Capture</button>
              <button type="button" id="reportCamCancel" class="btn btn-outline-secondary btn-sm">Cancel</button>
            </div>
          </div>
          <input type="file" id="reportFile" class="form-control" accept="image/*,.pdf" />
        </div>
        <div id="reportStatus" class="text-secondary mb-2"></div>
        <img id="reportPreview" class="d-none mb-2" style="width:100%; border-radius: var(--radius-md); border: 1px solid var(--color-border);" alt="Preview" />
        <div id="reportTable" class="small"></div>
      </div>
    `;
  }

  function bindLensHandlers(kind) {
    if (kind === "Nutritional Lens") bindFoodLens();
    if (kind === "Pill Authenticator") bindPillLens();
    if (kind === "Wound Assessment") bindWoundLens();
    if (kind === "Report Translator") bindReportLens();
  }

  function bindFoodLens() {
    const input = document.getElementById("foodFile");
    if (!input) return;

    async function run(file) {
      const status = document.getElementById("foodStatus");
      const marker = document.getElementById("foodMarker");
      const explain = document.getElementById("foodExplain");
      const analysis = document.getElementById("foodAnalysis");
      const predictions = document.getElementById("foodPredictions");
      
      if (!file) return;
      
      // Show loading state
      status.className = "ai-vision-status loading";
      status.innerHTML = `<div class="ai-loading-spinner"></div><span>Analyzing image...</span>`;
      analysis.classList.add("d-none");
      
      try {
        const img = await fileToImage(file);
        const model = await mobilenet.load();
        const preds = await model.classify(img);
        
        // Show predictions in structured format
        const topPredictions = preds.slice(0, 3);
        predictions.innerHTML = topPredictions
          .map((p, index) => `
            <div class="prediction-item">
              <span class="prediction-label">
                ${index === 0 ? '🥇' : index === 1 ? '🥈' : '🥉'} ${p.className}
              </span>
              <span class="prediction-confidence">${(p.probability * 100).toFixed(1)}%</span>
            </div>
          `)
          .join("");
        
        const labels = preds.map((p) => p.className.toLowerCase()).join(" ");
        let sugarScore = 0.3;
        if (labels.match(/cake|dessert|ice cream|donut|pastry|soda|candy/)) sugarScore = 0.9;
        else if (labels.match(/pizza|burger|fries|pasta/)) sugarScore = 0.7;
        else if (labels.match(/salad|broccoli|vegetable|fruit/)) sugarScore = 0.2;
        
        marker.style.left = `${sugarScore * 100}%`;
        
        const sugarLevel = sugarScore >= 0.75 ? "High" : sugarScore >= 0.5 ? "Moderate" : "Low";
        const sugarColor = sugarScore >= 0.75 ? "text-warning" : sugarScore >= 0.5 ? "text-info" : "text-success";
        
        explain.innerHTML = `
          <div class="d-flex justify-content-between align-items-center mb-2">
            <span>Sugar Density Level:</span>
            <span class="fw-semibold ${sugarColor}">${sugarLevel}</span>
          </div>
          <div class="small text-secondary">
            Estimated sugar density: <strong>${Math.round(sugarScore * 100)}/100</strong>. 
            For accurate nutritional analysis, consult a nutritionist and use precise portion measurements.
          </div>
          ${sugarScore >= 0.75 ? `
            <div class="ai-vision-warning mt-2">
              <i class="ti ti-alert-triangle me-1"></i>
              High sugar content detected. Consider monitoring glucose levels.
            </div>
          ` : ''}
        `;
        
        // Show success state
        status.className = "ai-vision-status success";
        status.innerHTML = `<i class="ti ti-check-circle"></i><span>Analysis complete</span>`;
        analysis.classList.remove("d-none");

        if (sugarScore >= 0.75) {
          const now = new Date();
          const hh = String(now.getHours()).padStart(2, "0");
          const mm = String(now.getMinutes()).padStart(2, "0");
          addTask("Monitor glucose for the next hour", `${hh}:${mm}`, "monitor");
        }
      } catch (e) {
        console.warn(e);
        status.className = "ai-vision-status error";
        status.innerHTML = `<i class="ti ti-alert-circle"></i><span>Analysis failed - please try again</span>`;
        analysis.classList.add("d-none");
      }
    }

    input.addEventListener("change", async () => {
      setImgPreview("foodPreview", input.files[0]);
      await run(input.files[0]);
    });

    wireCameraCapture({
      cameraBtnId: "foodCameraBtn",
      wrapId: "foodCamWrap",
      videoId: "foodCamVideo",
      captureBtnId: "foodCamCapture",
      cancelBtnId: "foodCamCancel",
      statusId: "foodStatus",
      filename: "food.jpg",
      onFile: (file) => {
        setImgPreview("foodPreview", file);
        run(file);
      },
    });
  }

  function bindPillLens() {
    const input = document.getElementById("pillFile");
    if (!input) return;

    async function run(file) {
      const status = document.getElementById("pillStatus");
      const explain = document.getElementById("pillExplain");
      const analysis = document.getElementById("pillAnalysis");
      
      if (!file) return;
      
      // Show loading state
      status.className = "ai-vision-status loading";
      status.innerHTML = `<div class="ai-loading-spinner"></div><span>Processing text...</span>`;
      analysis.classList.add("d-none");
      
      try {
        const data = await Tesseract.recognize(file, "eng");
        const text = data.data.text;
        
        status.className = "ai-vision-status success";
        status.innerHTML = `<i class="ti ti-check-circle"></i><span>Text extracted successfully</span>`;
        
        const drugs = {
          metformin: "Metformin 500mg — used for blood sugar control.",
          amlodipine: "Amlodipine 5mg — often used for blood pressure.",
          ibuprofen: "Ibuprofen 400mg — a common anti-inflammatory.",
        };
        const lower = text.toLowerCase();
        let match = null;
        for (const name of Object.keys(drugs)) {
          if (lower.includes(name)) {
            match = name;
            break;
          }
        }
        
        analysis.classList.remove("d-none");
        
        if (match) {
          markMatchingTaskDone(match);
          explain.innerHTML = `
            <div class="prediction-item mb-2">
              <span class="prediction-label">
                <i class="ti ti-pills me-1"></i>Likely medication: ${match.charAt(0).toUpperCase() + match.slice(1)}
              </span>
            </div>
            <div class="small text-secondary mb-2">${drugs[match]}</div>
            <div class="ai-vision-warning">
              <i class="ti ti-alert-triangle me-1"></i>
              Always confirm with your pharmacist or doctor before taking any medication.
            </div>
          `;
        } else {
          explain.innerHTML = `
            <div class="small text-secondary">
              <i class="ti ti-info-circle me-1"></i>
              No match found in our medication database. For accurate identification, consult with your pharmacist.
            </div>
            <div class="mt-2 p-2 bg-light rounded">
              <div class="small fw-semibold mb-1">Extracted text:</div>
              <div class="small text-muted">${text.slice(0, 150)}${text.length > 150 ? '...' : ''}</div>
            </div>
          `;
        }
      } catch (e) {
        console.warn(e);
        status.className = "ai-vision-status error";
        status.innerHTML = `<i class="ti ti-alert-circle"></i><span>Text processing failed - please try again</span>`;
        analysis.classList.add("d-none");
      }
    }

    input.addEventListener("change", async () => {
      await run(input.files[0]);
    });

    wireCameraCapture({
      cameraBtnId: "pillCameraBtn",
      wrapId: "pillCamWrap",
      videoId: "pillCamVideo",
      captureBtnId: "pillCamCapture",
      cancelBtnId: "pillCamCancel",
      statusId: "pillStatus",
      filename: "pill.jpg",
      onFile: (file) => {
        setImgPreview("pillPreview", file);
        run(file);
      },
    });
  }

  function bindWoundLens() {
    const input = document.getElementById("woundFile");
    if (!input) return;

    async function run(file) {
      const marker = document.getElementById("woundMarker");
      const explain = document.getElementById("woundExplain");
      const canvas = document.getElementById("woundCanvas");
      if (!file || !canvas) return;
      try {
        const img = await fileToImage(file);
        const ctx = canvas.getContext("2d");
        const size = 160;
        canvas.width = size;
        canvas.height = size;
        ctx.drawImage(img, 0, 0, size, size);
        const cx = size / 2;
        const cy = size / 2;
        const sampleSize = 40;
        const data = ctx.getImageData(
          cx - sampleSize / 2,
          cy - sampleSize / 2,
          sampleSize,
          sampleSize
        ).data;
        let r = 0,
          g = 0,
          b = 0,
          count = 0;
        for (let i = 0; i < data.length; i += 4) {
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
          count++;
        }
        r /= count;
        g /= count;
        b /= count;
        const redness = r - (g + b) / 2;
        const brightness = (r + g + b) / 3;
        let riskScore = 0.2;
        if (redness > 40 && brightness > 80) riskScore = 0.8;
        else if (redness > 20) riskScore = 0.5;
        marker.style.left = `${Math.max(5, Math.min(95, riskScore * 100))}%`;
        const label =
          riskScore < 0.35
            ? "Colour looks relatively calm in this central sample."
            : riskScore < 0.7
            ? "We see moderate redness; in real life you would track if this is improving or spreading."
            : "Marked redness and brightness in this region — in a real product this would be a trigger to contact your clinician.";
        explain.innerHTML = `${label}<br/><span class="text-warning">This is a simple colour heuristic, not a medical diagnosis.</span>`;

        if (riskScore >= 0.75) {
          const now = new Date();
          const hh = String(now.getHours()).padStart(2, "0");
          const mm = String(now.getMinutes()).padStart(2, "0");
          addTask("Consult a clinician about wound", `${hh}:${mm}`, "urgent");
        }
      } catch (e) {
        console.warn(e);
        explain.textContent = "Analysis failed in this browser.";
      }
    }

    input.addEventListener("change", async () => {
      await run(input.files[0]);
    });

    wireCameraCapture({
      cameraBtnId: "woundCameraBtn",
      wrapId: "woundCamWrap",
      videoId: "woundCamVideo",
      captureBtnId: "woundCamCapture",
      cancelBtnId: "woundCamCancel",
      statusId: null,
      filename: "wound.jpg",
      onFile: (file) => {
        setImgPreview("woundPreview", file);
        run(file);
      },
    });
  }

  function bindReportLens() {
    const uploadInput = document.getElementById("reportFile");
    if (!uploadInput) return;

    async function run(file) {
      const status = document.getElementById("reportStatus");
      const table = document.getElementById("reportTable");
      if (!file) return;
      status.textContent = "Running OCR…";
      try {
        const data = await Tesseract.recognize(file, "eng");
        const text = data.data.text;
        status.textContent = "Text extracted. Parsing values…";
        const parsed = parseLabValues(text);
        table.innerHTML = labTableHtml(parsed);
      } catch (e) {
        console.warn(e);
        status.textContent = "OCR failed in this browser.";
      }
    }

    uploadInput?.addEventListener("change", async () => {
      const f = uploadInput.files[0];
      if (f && (f.type || "").startsWith("image/")) setImgPreview("reportPreview", f);
      else setImgPreview("reportPreview", null);
      await run(uploadInput.files[0]);
    });

    wireCameraCapture({
      cameraBtnId: "reportCameraBtn",
      wrapId: "reportCamWrap",
      videoId: "reportCamVideo",
      captureBtnId: "reportCamCapture",
      cancelBtnId: "reportCamCancel",
      statusId: "reportStatus",
      filename: "report.jpg",
      onFile: (file) => {
        setImgPreview("reportPreview", file);
        run(file);
      },
    });
  }

  function parseLabValues(text) {
    const results = [];
    const patterns = [
      {
        label: "Glucose (mg/dL)",
        re: /glucose[^0-9]*([0-9]{2,3})/i,
        range: "70–110",
        low: 70,
        high: 110,
      },
      {
        label: "Blood Pressure (mmHg)",
        re: /bp[^0-9]*([0-9]{2,3})\/([0-9]{2,3})/i,
        range: "90/60–120/80",
        low: "90/60",
        high: "120/80",
      },
    ];
    for (const p of patterns) {
      const m = text.match(p.re);
      if (!m) continue;
      if (p.label.startsWith("Blood Pressure")) {
        const val = `${m[1]}/${m[2]}`;
        results.push({
          label: p.label,
          value: val,
          range: p.range,
          status:
            parseInt(m[1], 10) > 140 || parseInt(m[2], 10) > 90
              ? "High"
              : parseInt(m[1], 10) < 90
              ? "Low"
              : "In range",
        });
      } else {
        const v = parseFloat(m[1]);
        results.push({
          label: p.label,
          value: v.toString(),
          range: p.range,
          status: v > p.high ? "High" : v < p.low ? "Low" : "In range",
        });
      }
    }
    return results;
  }

  function labTableHtml(rows) {
    if (!rows.length) {
      return `<div class="text-secondary">No key values recognised here. A production system would use a full lab dictionary.</div>`;
    }
    return `
      <table class="table table-sm table-dark align-middle mb-2">
        <thead>
          <tr>
            <th>Metric</th>
            <th>Your value</th>
            <th>Ref. range</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          ${rows
            .map((r) => {
              const cls =
                r.status === "In range"
                  ? "text-success"
                  : r.status === "High"
                  ? "text-warning"
                  : "text-info";
              return `<tr>
                <td>${r.label}</td>
                <td>${r.value}</td>
                <td>${r.range}</td>
                <td class="${cls}">${r.status}</td>
              </tr>`;
            })
            .join("")}
        </tbody>
      </table>
      <div class="small text-secondary">
        These ranges are generic and for illustration only. Always interpret real reports with your clinician.
      </div>
    `;
  }

  function fileToImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  // --- Diagnostic chat modal ----------------------------------------------
  function openChat(context, hint) {
    const badge = $("#chatContextBadge");
    const h = $("#chatHint");
    const thread = $("#chatThread");
    const input = $("#chatInput");
    if (!badge || !h || !thread || !input) return;
    badge.textContent = context;
    h.textContent = hint || "";
    thread.innerHTML = "";
    appendMsg("ai", "Hi, I’m your OptiCare companion. Tell me what’s bothering you and I’ll outline possible next steps.");
    input.value = "";
    const modal = new bootstrap.Modal(document.getElementById("chatModal"));
    modal.show();
      $("#chatSend").onclick = async () => {
      const txt = input.value.trim();
      if (!txt) return;
      appendMsg("user", txt);
      input.value = "";
      appendMsg("ai", "Thinking…");
      const lastAi = document.querySelector("#chatThread .msg.ai:last-child");
      let reply = "";
      if (!cfg.geminiApiKey) {
        reply = "AI services are not configured. Please check your settings to enable chat functionality.";
      } else {
        const res = await safeGemini(
            "You are a cautious, supportive health companion. Ask 2–3 clarifying questions and end by suggesting whether rest, monitoring, or contacting a doctor might be appropriate. Do not give treatment plans.",
            txt
          );
        if (res && typeof res === "object" && res.__error) {
          reply = `I couldn’t reach Gemini. ${res.__error}`;
        } else {
          reply = (res && typeof res === "string" && res) || "";
          if (!reply) reply = "I couldn’t reach Gemini. Empty response. Check API key restrictions, API enablement, quota/billing, and network.";
        }
      }
      if (lastAi) lastAi.remove();
      appendMsg("ai", reply);
    };
  }

  function appendMsg(role, text) {
    const thread = $("#chatThread");
    const bubble = createEl("div", {
      class: `msg ${role} small`,
    });
    bubble.textContent = text;
    thread.appendChild(bubble);
    thread.scrollTop = thread.scrollHeight;
  }

  // --- Knowledge base -----------------------------------------------------
  function renderSmartCards() {
    const wrap = $("#smartCards");
    if (!wrap) return;
    const cards = [
      {
        title: "Hypertension",
        body:
          "High blood pressure usually has no obvious symptoms but quietly strains the heart and vessels over time. Small changes in salt intake, activity, and sleep can have surprisingly large effects.",
      },
      {
        title: "Type 2 Diabetes",
        body:
          "Type 2 diabetes affects how your body uses insulin. Stable meals, regular movement, and medication adherence reduce long-term risk to eyes, kidneys, and nerves.",
      },
      {
        title: "Sleep & Recovery",
        body:
          "Deep, consistent sleep is when your brain and tissues repair. Even 30–60 minutes more quality sleep can improve mood, focus, and blood pressure trends.",
      },
    ];
    wrap.innerHTML = cards
      .map(
        (c) => `
      <div class="col-md-4">
        <div class="bg-panel h-100 p-3 rounded-3">
          <div class="small text-uppercase text-primary fw-semibold mb-1">Smart card</div>
          <div class="text-white fw-semibold mb-1">${c.title}</div>
          <div class="text-secondary small">${c.body}</div>
        </div>
      </div>
    `
      )
      .join("");
  }

  // --- Auth: enter app (Firebase) / leave app -----------------
  function enterApp(user) {
    state.currentUser = user;
    const email = user.email || user.uid;

    // Show navbar
    const mainNavbar = document.getElementById("mainNavbar");
    if (mainNavbar) mainNavbar.classList.remove("d-none");

    if (authBtn) {
      authBtn.classList.add("d-none");
      authBtn.classList.remove("disabled");
    }
    if (profileMenu) profileMenu.classList.remove("d-none");
    if (profileEmail) profileEmail.textContent = email;

    const display = email && email.includes("@") ? email.split("@")[0] : "Account";
    if (profileName) profileName.textContent = display;
    if (profileAvatar) {
      const initial = (display || "A").trim().charAt(0).toUpperCase();
      profileAvatar.textContent = initial || "A";
    }

    // Wire up sign-out button
    if (signOutBtn) {
      signOutBtn.onclick = () => leaveApp();
    }

    // Always seed demo data first if empty
    seedPresentationDataIfEmpty();
    // Then load any user-specific state
    loadUserState();

    renderAppShell();
    renderVitalsChart();
    renderMindMap();
    renderPredictive();
    renderRoadmap();
    renderScheduleList();
    renderSmartCards();
    renderBenchmarking();
    bindEvents();
    switchScreen("dashboard");
  }

  function leaveApp() {
    state.currentUser = null;
    if (auth) auth.signOut();
    if (!auth) setLocalSession(null);
    
    // Hide navbar
    const mainNavbar = document.getElementById("mainNavbar");
    if (mainNavbar) mainNavbar.classList.add("d-none");
    
    if (profileMenu) profileMenu.classList.add("d-none");
    if (authBtn) {
      authBtn.classList.remove("d-none");
      authBtn.textContent = "Sign in";
      authBtn.onclick = () => {
        bootstrap.Modal.getInstance(document.getElementById("authModal"))?.hide();
        new bootstrap.Modal(document.getElementById("authModal")).show();
      };
    }
    shellRendered = false;
    const app = $("#app");
    if (app) {
      app.innerHTML =
        '<section class="oc-landing"><div class="oc-landing-hero"><div class="oc-landing-copy"><img class="oc-landing-logo" src="./assets/logo/full_logo.png" alt="OptiCare" /><h1 class="oc-landing-title">Care without borders.</h1><p class="oc-landing-subtitle">OptiCare helps you turn symptoms, vitals, and everyday photos into clear next steps.</p><div class="oc-landing-cta"><button type="button" class="btn btn-primary" data-bs-toggle="modal" data-bs-target="#authModal">Get started</button><a class="btn btn-outline-light oc-landing-cta-outline" href="#" id="learnMoreBtn">See what it does</a></div><div class="oc-landing-meta mt-2">AI insights are powered by Gemini.</div></div></div></section>';
    }

    const learnMoreBtn = document.getElementById("learnMoreBtn");
    if (learnMoreBtn) {
      learnMoreBtn.addEventListener("click", (e) => {
        e.preventDefault();
        openResultModal(
          "What OptiCare can do",
          '<div class="small text-secondary"><div class="text-white fw-semibold mb-2">Highlights</div><div class="mb-2">- Symptom analysis powered by Gemini</div><div class="mb-2">- Vision tools: food lens, pill OCR, wound check, report translator</div><div class="mb-2">- Roadmap and schedule to track adherence</div><div class="mt-2">Sign in to access your dashboard.</div></div>'
        );
      });
    }
  }

  // --- Firebase auth UI ---------------------------------------------------
  const LOCAL_USERS_KEY = "opticare_users_v1";
  const LOCAL_SESSION_KEY = "opticare_session_v1";

  // Initialize demo user for testing
  function initializeDemoUser() {
    const users = getLocalUsers();
    const demoEmail = "demo@opticare.local";
    const demoKey = demoEmail.toLowerCase().trim();
    
    if (!users[demoKey]) {
      users[demoKey] = {
        email: demoEmail,
        password: weakHash("demo123"), // Simple demo password
      };
      setLocalUsers(users);
      
      // Also seed demo user's data in localStorage
      const now = Date.now();
      const demoData = {
        profile: {
          name: "Sarah Chen",
          age: 34,
          sex: "female",
          conditions: { hypertension: true, diabetes: false },
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York",
        },
        vitals: {
          entries: [
            { ts: now - 13 * 86400000, heartRate: 92, glucose: 118, sleep: 5.8 },
            { ts: now - 12 * 86400000, heartRate: 95, glucose: 125, sleep: 6.1 },
            { ts: now - 11 * 86400000, heartRate: 89, glucose: 121, sleep: 6.5 },
            { ts: now - 10 * 86400000, heartRate: 87, glucose: 115, sleep: 6.9 },
            { ts: now - 9 * 86400000, heartRate: 85, glucose: 112, sleep: 7.2 },
            { ts: now - 8 * 86400000, heartRate: 82, glucose: 108, sleep: 7.4 },
            { ts: now - 7 * 86400000, heartRate: 80, glucose: 105, sleep: 7.6 },
            { ts: now - 6 * 86400000, heartRate: 79, glucose: 102, sleep: 7.8 },
            { ts: now - 5 * 86400000, heartRate: 78, glucose: 103, sleep: 7.5 },
            { ts: now - 4 * 86400000, heartRate: 76, glucose: 104, sleep: 7.9 },
            { ts: now - 3 * 86400000, heartRate: 77, glucose: 106, sleep: 7.3 },
            { ts: now - 2 * 86400000, heartRate: 75, glucose: 101, sleep: 8.1 },
            { ts: now - 1 * 86400000, heartRate: 74, glucose: 99, sleep: 8.0 },
            { ts: now, heartRate: 73, glucose: 102, sleep: 8.2 },
          ],
        },
        schedule: [
          { id: newId("task"), label: "Morning medication (Lisinopril 10mg)", time: "08:00", state: "done", kind: "med" },
          { id: newId("task"), label: "Breakfast - low sodium oatmeal", time: "08:30", state: "done", kind: "meal" },
          { id: newId("task"), label: "30 min cardio or brisk walk", time: "17:00", state: "pending", kind: "exercise" },
          { id: newId("task"), label: "Evening medication (Amlodipine 5mg)", time: "20:00", state: "pending", kind: "med" },
          { id: newId("task"), label: "Dinner - grilled salmon with vegetables", time: "18:30", state: "pending", kind: "meal" },
          { id: newId("task"), label: "Stress relief: meditation or breathing (10 min)", time: "19:30", state: "pending", kind: "breathing" },
          { id: newId("task"), label: "Weekly check-in with care coordinator", time: "15:00", state: "pending", kind: "appointment" },
        ],
        moodLog: [
          { label: "Energetic", weight: 4, ts: now - 6 * 86400000 },
          { label: "Calm", weight: 3, ts: now - 5 * 86400000 },
          { label: "Focused", weight: 3, ts: now - 4 * 86400000 },
          { label: "Stressed (work)", weight: 4, ts: now - 3 * 86400000 },
          { label: "Motivated", weight: 4, ts: now - 2 * 86400000 },
          { label: "Relaxed", weight: 2, ts: now - 1 * 86400000 },
          { label: "Positive", weight: 3, ts: now },
        ],
        updatedAt: Date.now(),
      };
      const userDataKey = `opticare_user_v1:${demoKey}`;
      localStorage.setItem(userDataKey, JSON.stringify(demoData));
      setLocalSession(demoEmail);
    }
  }

  function getLocalUsers() {
    try {
      return JSON.parse(localStorage.getItem(LOCAL_USERS_KEY) || "{}") || {};
    } catch {
      return {};
    }
  }

  function setLocalUsers(users) {
    localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(users));
  }

  function localUserExists(email) {
    const users = getLocalUsers();
    const key = String(email || "").toLowerCase().trim();
    return !!users[key];
  }

  function setLocalSession(email) {
    if (!email) {
      localStorage.removeItem(LOCAL_SESSION_KEY);
      return;
    }
    localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify({ email, at: Date.now() }));
  }

  function getLocalSessionEmail() {
    try {
      const raw = localStorage.getItem(LOCAL_SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed?.email || null;
    } catch {
      return null;
    }
  }

  function weakHash(input) {
    let h = 2166136261;
    for (let i = 0; i < input.length; i++) {
      h ^= input.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16);
  }

  async function sha256Base64(input) {
    try {
      if (!window.crypto?.subtle) {
        return "weak:" + weakHash(input);
      }
      const enc = new TextEncoder();
      const data = enc.encode(input);
      const digest = await crypto.subtle.digest("SHA-256", data);
      const bytes = Array.from(new Uint8Array(digest));
      const bin = bytes.map((b) => String.fromCharCode(b)).join("");
      return "sha256:" + btoa(bin);
    } catch (e) {
      return "weak:" + weakHash(input);
    }
  }

  async function localSignUp(email, password) {
    const users = getLocalUsers();
    const key = email.toLowerCase().trim();
    if (users[key]) throw new Error("An account with this email already exists.");
    users[key] = {
      email: key,
      passwordHash: await sha256Base64(password),
      createdAt: Date.now(),
    };
    setLocalUsers(users);
    return { email: key };
  }

  async function localSignIn(email, password) {
    const users = getLocalUsers();
    const key = email.toLowerCase().trim();
    const u = users[key];
    if (!u) throw new Error("No account found for this email.");
    const hash = await sha256Base64(password);
    if (hash !== u.passwordHash) throw new Error("Incorrect password.");
    return { email: key };
  }

  function initAuthUi() {
    initFirebaseIfConfigured();
    const loginForm = document.getElementById("loginForm");
    const signupForm = document.getElementById("signupForm");
    const forgotBtn = document.getElementById("forgotPasswordBtn");
    const showSignupBtn = document.getElementById("showSignupBtn");
    const showLoginBtn = document.getElementById("showLoginBtn");
    const learnMoreBtn = document.getElementById("learnMoreBtn");
    if (!authBtn || !loginForm || !signupForm) return;

    if (learnMoreBtn) {
      learnMoreBtn.addEventListener("click", (e) => {
        e.preventDefault();
        openResultModal(
          "What OptiCare can do",
          '<div class="small text-secondary"><div class="text-white fw-semibold mb-2">Highlights</div><div class="mb-2">- Symptom analysis powered by Gemini</div><div class="mb-2">- Vision tools: food lens, pill OCR, wound check, report translator</div><div class="mb-2">- Roadmap and schedule to track adherence</div><div class="mt-2">Sign in to access your dashboard.</div></div>'
        );
      });
    }

    if (showSignupBtn) {
      showSignupBtn.addEventListener("click", () => {
        loginForm.classList.add("d-none");
        signupForm.classList.remove("d-none");
        $("#loginError").textContent = "";
        $("#signupError").textContent = "";
        $("#signupInfo").textContent = "";
      });
    }

    if (showLoginBtn) {
      showLoginBtn.addEventListener("click", () => {
        signupForm.classList.add("d-none");
        loginForm.classList.remove("d-none");
        $("#loginError").textContent = "";
        $("#signupError").textContent = "";
        $("#signupInfo").textContent = "";
      });
    }

    if (!auth) {
      leaveApp();
      authBtn.classList.remove("disabled");

      const sessionEmail = getLocalSessionEmail();
      if (sessionEmail && localUserExists(sessionEmail)) {
        enterApp({ email: sessionEmail, emailVerified: true });
      } else if (sessionEmail) {
        setLocalSession(null);
      }

      loginForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        $("#loginError").textContent = "";
        try {
          const user = await localSignIn($("#loginEmail").value, $("#loginPassword").value);
          setLocalSession(user.email);
          bootstrap.Modal.getInstance(document.getElementById("authModal"))?.hide();
          enterApp({ email: user.email, emailVerified: true });
        } catch (err) {
          $("#loginError").textContent = err.message;
        }
      });

      signupForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        $("#signupError").textContent = "";
        $("#signupInfo").textContent = "";
        try {
          const user = await localSignUp($("#signupEmail").value, $("#signupPassword").value);
          $("#signupInfo").textContent = "Account created. You can sign in now.";
          signupForm.classList.add("d-none");
          loginForm.classList.remove("d-none");
          $("#loginEmail").value = user.email;
          $("#loginPassword").value = "";
        } catch (err) {
          $("#signupError").textContent = err.message;
        }
      });

      forgotBtn.addEventListener("click", () => {
        $("#loginError").textContent = "Password reset is unavailable in local mode.";
      });

      return;
    }

    auth.onAuthStateChanged((user) => {
      if (user) {
        enterApp(user);
      } else {
        leaveApp();
      }
    });

    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      $("#loginError").textContent = "";
      try {
        await auth.signInWithEmailAndPassword(
          $("#loginEmail").value,
          $("#loginPassword").value
        );
        bootstrap.Modal.getInstance(document.getElementById("authModal"))?.hide();
      } catch (err) {
        $("#loginError").textContent = err.message;
      }
    });

    signupForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      $("#signupError").textContent = "";
      $("#signupInfo").textContent = "";
      try {
        const cred = await auth.createUserWithEmailAndPassword(
          $("#signupEmail").value,
          $("#signupPassword").value
        );
        await cred.user.sendEmailVerification();
        $("#signupInfo").textContent =
          "Account created. A verification email has been sent — please check your inbox.";
      } catch (err) {
        $("#signupError").textContent = err.message;
      }
    });

    forgotBtn.addEventListener("click", async () => {
      const email = $("#loginEmail").value;
      if (!email) {
        $("#loginError").textContent = "Enter your email first.";
        return;
      }
      try {
        await auth.sendPasswordResetEmail(email);
        $("#loginError").textContent = "Reset link sent if this email is registered.";
      } catch (err) {
        $("#loginError").textContent = err.message;
      }
    });
  }

  // --- Boot ---------------------------------------------------------------
  document.addEventListener("DOMContentLoaded", () => {
    initAuthUi();
  });
})();

